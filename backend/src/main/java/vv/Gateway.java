package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.*;
import java.net.URI;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import redis.clients.jedis.JedisPooled;

@RestController
@ConditionalOnProperty(name = "unit", havingValue = "gateway")
class Gateway extends Core {
  final JedisPooled redis = new JedisPooled(URI.create(env("REDIS_URL", "redis://redis:6379")));
  final boolean extended = "true".equals(System.getenv("VV_DATA_STACK"));
  final Staff staff = new Staff();
  final Accounts accounts = new Accounts(staff);
  final String origin = System.getenv("ORIGIN");
  final Protection security = new Protection(this);
  final Admission queue = new Admission(this);
  static final String COOKIE = "__Host-vv";

  String sid(String cookies) {
    if (cookies != null)
      for (String c : cookies.split(";"))
        if (c.strip().startsWith(COOKIE + "=")) {
          var raw = c.strip().substring(COOKIE.length() + 1);
          return raw.matches("[A-Za-z0-9_-]{43}") ? Accounts.fingerprint(raw) : "";
        }
    return "";
  }

  Map<String, Object> session(String token) {
    if (token.isEmpty()) return null;
    var rows =
        db.queryForList(
            "select s.*,a.email,a.address_box,a.verified from sessions s left join accounts a on"
                + " s.actor=a.id and s.privilege='buyer' where s.sid=? and s.expires>now() and"
                + " (s.privilege in ('guest','operator','scanner') or a.id is not null)",
            token);
    if (rows.isEmpty()) return null;
    // Read the live session secret from Redis. PostgreSQL owns identity and revocation.
    var row = rows.getFirst();
    if (row.get("email") != null) row.put("email", accounts.contacts.address(row));
    if (Set.of("operator", "scanner").contains(row.get("privilege"))) {
      if (row.get("actor").toString().startsWith("local-")) {
        if (!security.local) return null;
      } else if (db.queryForList(
              "select 1 from employees e join passkeys k on k.owner_id=e.owner_id and"
                  + " k.credential=e.credential where not k.disabled and e.owner_id=? and"
                  + " e.privilege=? and e.assignment is not distinct from ?",
              row.get("actor"),
              row.get("privilege"),
              row.get("assignment"))
          .isEmpty()) return null;
    }
    try {
      String csrf = redis.get("vv:session:" + token);
      if (csrf == null || !Accounts.fingerprint(csrf).equals(row.get("csrf"))) return null;
      row.put("csrf", csrf);
      return row;
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Session store unavailable");
    }
  }

  void throttle(String k, long max) {
    try {
      String key = "limit:" + k;
      long n =
          (Long)
              redis.eval(
                  "local count=redis.call('INCR',KEYS[1]); if count==1 then"
                      + " redis.call('EXPIRE',KEYS[1],60) end; return count",
                  List.of(key),
                  List.of());
      check(n <= max, 429, "Too many requests. Wait a minute.");
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      check(false, 503, "Admission paused");
    }
  }

  Object login(
      String prev,
      java.util.function.Supplier<String> identity,
      String role,
      String assignment,
      HttpServletResponse res,
      String trace) {
    String raw = Accounts.secret(), token = Accounts.fingerprint(raw), csrf = Accounts.secret();
    Object result =
        tx.execute(
            status -> {
              if (!prev.isEmpty()) {
                int consumed =
                    db.update("delete from sessions where sid=? and expires>now()", prev);
                check(consumed == 1, 401, "Session changed. Refresh the page.");
              }
              String actor = identity.get();
              db.update(
                  "insert into sessions(sid,actor,privilege,csrf,expires,assignment,device_label)"
                      + " values(?,?,?,?,now()+interval '45 minutes',?,?)",
                  token,
                  actor,
                  role,
                  Accounts.fingerprint(csrf),
                  assignment,
                  security.device());
              try {
                redis.setex("vv:session:" + token, 2700, csrf);
              } catch (redis.clients.jedis.exceptions.JedisException ex) {
                throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "Session store unavailable");
              }
              if (!role.equals("guest")) audit(actor, "login-" + role, 200, trace);
              return info(session(token));
            });
    forget(prev);
    res.setHeader(
        "Set-Cookie",
        COOKIE + "=" + raw + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2700");
    return result;
  }

  void forget(String token) {
    if (token.isEmpty()) return;
    try {
      redis.del("vv:session:" + token);
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      metrics.counter("vv.session.cleanup.failed").increment();
    }
  }

  void audit(String actor, String operation, int code, String trace) {
    db.update(
        "insert into audit(actor,operation,outcome,trace) values(?,?,?,?)",
        actor,
        operation,
        code,
        trace);
  }

  @Scheduled(fixedDelay = 60000)
  void expire() {
    db.update("delete from sessions where expires<=now()");
  }

  Object signOut(HttpServletResponse res) {
    res.setHeader("Set-Cookie", COOKIE + "=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
    return of("signedOut", true);
  }

  void limitLogin(HttpServletRequest req, String path, String email) {
    throttle("auth-ip:" + req.getRemoteAddr(), 40);
    throttle("auth-id:" + path + ":" + Accounts.fingerprint(email), 8);
  }

  Object customer(
      HttpServletRequest req,
      HttpServletResponse res,
      Actor a,
      String path,
      String token,
      ObjectNode j,
      Map<String, Object> s) {
    boolean change = path.equals("/auth/password");
    if (change) {
      a.require("buyer");
      fields(j, "password", "newPassword");
    } else {
      a.require("guest");
      fields(j, "email", "password");
    }
    boolean signup = path.equals("/auth/signup");
    String email = change ? s.get("email").toString() : Accounts.email(j);
    limitLogin(req, path, email);
    if (!change) security.challenge(req);
    String pass = Accounts.password(j, "password", email, signup);
    String hash = signup ? staff.hash(pass) : accounts.verify(db, email, pass);
    if (change) {
      String replacement = Accounts.password(j, "newPassword", email, true);
      check(!pass.equals(replacement), 400, "Choose a different password.");
      String updated = staff.hash(replacement);
      var revoked =
          tx.execute(
              status -> {
                int count =
                    db.update(
                        "update accounts set password_hash=? where id=? and password_hash=?",
                        updated,
                        a.id(),
                        hash);
                check(count == 1, 401, "Sign in again.");
                audit(a.id(), "password-changed", 200, a.trace());
                return db.queryForList(
                    "delete from sessions where actor=? returning sid", String.class, a.id());
              });
      revoked.forEach(this::forget);
      security.message(email, "Password changed", "You have been signed out on all devices.");
      return signOut(res);
    }
    var result =
        login(
            token,
            () -> {
              String id = accounts.identify(db, email, hash, signup);
              if (signup) audit(id, "signup", 200, a.trace());
              return id;
            },
            "buyer",
            null,
            res,
            a.trace());
    if (!signup
        && Boolean.TRUE.equals(
            db.queryForObject(
                "select verified from accounts where email in (?,?)",
                Boolean.class,
                accounts.contacts.index(email),
                email))) security.notifyLogin(email, "customer");
    return result;
  }

  Object info(Map<String, Object> s) {
    String token = s.get("sid").toString(), admit = uid();
    try {
      redis.setex("pass:" + token + ":" + admit, 180, "1");
    } catch (redis.clients.jedis.exceptions.JedisException e) {
      check(false, 503, "Waiting room temporarily closed");
    }
    return of(
        "remainingMs",
        Math.max(
            0L, ((java.sql.Timestamp) s.get("expires")).getTime() - System.currentTimeMillis()),
        "email",
        Objects.toString(s.get("email"), ""),
        "csrf",
        s.get("csrf"),
        "role",
        s.get("privilege"),
        "admission",
        admit,
        "assignment",
        Objects.toString(s.get("assignment"), ""));
  }

  void page(HttpServletRequest req, ObjectNode j) {
    int page = Integer.parseInt(Objects.toString(req.getParameter("page"), "1"));
    int size = Integer.parseInt(Objects.toString(req.getParameter("size"), "20"));
    check(
        page >= 1 && page <= 10000 && size >= 1 && size <= 50,
        400,
        "Page must be 1–10000 and size 1–50");
    j.put("page", page).put("size", size);
  }

  @RequestMapping("/api/**")
  public Object route(
      HttpServletRequest req,
      HttpServletResponse res,
      @RequestBody(required = false) JsonNode body) {
    String path = req.getRequestURI().substring(4),
        method = req.getMethod(),
        token = sid(req.getHeader("Cookie")),
        trace = res.getHeader("X-Trace-Id");
    String actor = "guest";

    try {
      if (method.equals("GET") && !path.equals("/session"))
        throttle("reads:" + req.getRemoteAddr(), Integer.parseInt(env("READ_LIMIT", "6000")));
      var s = session(token);
      if (path.equals("/session") && method.equals("GET")) {
        throttle("join:" + req.getRemoteAddr(), Integer.parseInt(env("JOIN_LIMIT", "240")));
        return s == null ? login("", Core::uid, "guest", null, res, trace) : info(s);
      }
      check(s != null, 401, "Session expired. Refresh the page.");
      actor = s.get("actor").toString();
      var a = new Actor(actor, s.get("privilege").toString(), trace, (String) s.get("assignment"));
      boolean write = !method.equals("GET");
      if (write) {
        check(
            origin.equals(req.getHeader("Origin")) && s.get("csrf").equals(req.getHeader("X-CSRF")),
            403,
            "Verify session and origin");
        throttle("actor:" + actor, 100);
        throttle("network:" + req.getRemoteAddr(), Integer.parseInt(env("WRITE_LIMIT", "3000")));
        throttle("tenant:local", 10000);
      }
      ObjectNode j = json.createObjectNode();
      if (body != null) {
        check(body.isObject(), 400, "Expected object");
        j.setAll((ObjectNode) body);
      }
      if (path.startsWith("/security/"))
        return security.route(path.substring(10), req, res, a, token, s, j);
      if (method.equals("POST")
          && Set.of("/holds", "/checkout", "/operator", "/shows", "/refunds", "/scans", "/queue")
              .contains(path))
        check(!security.locked(), 503, "Venue operations are paused. Please try again later.");
      if (method.equals("POST") && path.matches("/bookings/[^/]+/(cancel|reissue)"))
        check(!security.locked(), 503, "Venue operations are paused.");
      if (method.equals("POST")
          && Set.of("/auth/login", "/auth/signup", "/auth/password").contains(path)) {
        return customer(req, res, a, path, token, j, s);
      }
      if (method.equals("POST") && path.equals("/session")) {
        a.require("guest");
        check(security.local, 403, "Use your staff passkey and password.");
        fields(j, "role", "pin", "show");
        String role = str(j, "role");
        throttle("login:" + req.getRemoteAddr(), 15);
        boolean op = role.equals("operator");
        String show = str(j, "show");
        check(
            (op || role.equals("scanner")) && staff.matches(op, str(j, "pin")),
            403,
            "Invalid staff access");
        return login(token, () -> "local-" + role, role, op ? null : show, res, trace);
      }
      if (method.equals("DELETE") && path.equals("/session")) {
        db.update("delete from sessions where sid=?", token);
        forget(token);
        audit(actor, "logout", 200, trace);
        return signOut(res);
      }
      if (path.matches("/(bookings|holds|checkout|cart)(/.*)?")) {
        check(!a.role().equals("guest"), 401, "Sign in to book or view tickets.");
        a.require("buyer");
      }
      if (path.equals("/cart") && method.equals("GET")) return cart(a);
      if (path.equals("/sales") && method.equals("GET")) {
        a.require("operator");
        return post("payment", "/sales", new Command(a, json.createObjectNode()));
      }
      if (method.equals("GET") && path.matches("/shows/[^/]+/seats")) {
        String id = path.split("/")[2];
        var cmd = new Command(a, j.put("show", id));
        JsonNode data;
        try {
          data = post("booking", "/v/seats", cmd);
        } catch (ResponseStatusException ex) {
          if (ex.getStatusCode().value() != 404) throw ex;
          post("catalog", "/v/prepare", cmd);
          data = post("booking", "/v/seats", cmd);
        }
        var result = (ObjectNode) data;
        result.set("inventory", read(result.path("inventory").asText()));
        return result;
      }
      if (method.equals("GET") && path.equals("/shows")) {
        page(req, j);
        for (String key : List.of("q", "city", "day", "kind", "status")) {
          String value = Objects.toString(req.getParameter(key), "").strip();
          check(value.length() <= 80, 400, "Search is too long");
          j.put(key, value);
        }
        j.remove("matches");
        JsonNode discovery = null;
        if (extended) {
          try {
            discovery = post("catalog", "/v/discover", new Command(a, j));
            j.set("matches", discovery.path("ids"));
          } catch (ResponseStatusException unavailable) {
            metrics.counter("vv.catalogue.fallback").increment();
          }
        }
        var pageData = (ObjectNode) post("booking", "/v/browse", new Command(a, j));
        if (extended) {
          pageData.put("search", discovery == null ? "literal" : discovery.path("search").asText());
          pageData.put(
              "catalogue", discovery == null ? "snapshot" : discovery.path("catalogue").asText());
          if (discovery != null)
            for (var item : pageData.path("items")) {
              String event = item.path("id").asText().split("~")[0];
              if (discovery.path("titles").has(event))
                ((ObjectNode) item).put("title", discovery.path("titles").get(event).asText());
            }
        }
        return pageData;
      }
      if (method.equals("POST") && path.equals("/shows")) {
        a.require("operator");
        return post("catalog", "/v/prepare", new Command(a, j));
      }
      if (Set.of("/holds", "/checkout", "/queue").contains(path)) a.require("buyer");
      if (!security.local && Set.of("/holds", "/checkout", "/queue").contains(path))
        check(
            Boolean.TRUE.equals(s.get("verified")),
            403,
            "Verify your email under My account → Security before booking.");
      if (path.equals("/queue") && method.equals("POST")) {
        a.require("buyer");
        fields(j, "show", "leave");
        return of("position", queue.position(str(j, "show"), actor, j.path("leave").asBoolean()));
      }
      String target;
      if (path.equals("/holds") && method.equals("POST")) {
        a.require("buyer");
        try {
          check(
              "1".equals(redis.get("pass:" + token + ":" + req.getHeader("X-Admission"))),
              403,
              "Refresh admission");
        } catch (redis.clients.jedis.exceptions.JedisException e) {
          check(false, 503, "Admission temporarily paused");
        }
        if (req.getHeader("Idempotency-Key") != null)
          j.put("holdKey", req.getHeader("Idempotency-Key"));
        check(queue.position(str(j, "show"), actor, false) == 0, 429, "Please wait for your turn.");
        target = "hold";
      } else if (path.matches("/holds/[^/]+") && method.equals("DELETE")) {
        target = "release";
        j.put("id", path.split("/")[2]);
      } else if (path.equals("/checkout") && method.equals("POST")) target = "checkout";
      else if (path.equals("/bookings") && method.equals("GET")) {
        page(req, j);
        target = "history";
      } else if (path.matches("/bookings/[^/]+") && method.equals("GET")) {
        target = "detail";
        j.put("id", path.split("/")[2]);
      } else if (path.matches("/bookings/[^/]+/(cancel|reissue)") && method.equals("POST")) {
        target = path.split("/")[3];
        j.put("id", path.split("/")[2]);
      } else if (path.equals("/scans") && method.equals("POST")) {
        a.require("scanner");
        check(str(j, "show").equals(a.assignment()), 403, "Wrong event");
        queue.resolve(j);
        target = "scan";
      } else if (path.equals("/refunds") && method.equals("POST")) {
        a.require("operator");
        target = "refunds";
      } else if (path.equals("/operator") && method.equals("POST")) {
        a.require("operator");
        target = "admin";
      } else throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown endpoint");
      var result = post("booking", "/v/" + target, new Command(a, j));
      queue.rotate(result);
      if (target.equals("detail")
          && result.path("hostedPayment").asBoolean()
          && "PENDING".equals(result.path("status").asText())
          && !security.locked()) {
        var hosted = post("payment", "/checkout-url", new Command(a, j));
        if (hosted.path("url").asText().startsWith("https://checkout.stripe.com/"))
          ((ObjectNode) result).put("paymentUrl", hosted.get("url").asText());
      }
      if (write) audit(actor, "booking-" + target, 200, trace);
      if (Set.of("hold", "release", "checkout").contains(target))
        rememberCart(
            a,
            target.equals("release") ? j.path("id").asText() : result.path("ticket").asText(""),
            result);
      if (target.equals("checkout") && result.path("status").asText().equals("PENDING"))
        res.setStatus(202);
      return result;
    } catch (ResponseStatusException e) {
      if (e.getStatusCode().value() == 429 || e.getStatusCode().value() == 503)
        res.setHeader("Retry-After", e.getStatusCode().value() == 429 ? "60" : "3");
      if (e.getStatusCode().value() == 429
          && (path.startsWith("/auth/")
              || path.startsWith("/security/")
              || path.equals("/session"))) security.alert("account-throttled");
      if (writeMethod(method))
        db.update(
            "insert into audit(actor,operation,outcome,trace) values(?,?,?,?)",
            actor,
            Set.of("/auth/login", "/auth/signup", "/auth/password", "/session").contains(path)
                ? method + " " + path
                : path.startsWith("/security/") ? "security-rejected" : method,
            e.getStatusCode().value(),
            trace);
      throw e;
    }
  }

  // Only the latest hold ID is cached. The booking service checks ownership and status.
  static String cartKey(Actor a) {
    return "vv:cart:" + a.id();
  }

  void removeCart(Actor a, String ref) {
    redis.eval(
        "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0"
            + " end",
        List.of(cartKey(a)),
        List.of(ref));
  }

  void rememberCart(Actor a, String ref, JsonNode order) {
    if (ref.isEmpty()) return;
    try {
      long ttl = order.path("expires").asLong() - order.path("serverTime").asLong();
      if (order.path("status").asText().equals("HELD") && ttl > 0)
        redis.psetex(cartKey(a), Math.min(300000, ttl), ref);
      else removeCart(a, ref);
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      metrics.counter("vv.cart.write.failed").increment();
    }
  }

  Object cart(Actor a) {
    try {
      String ref = redis.get(cartKey(a));
      if (ref != null) {
        try {
          var detail =
              post("booking", "/v/detail", new Command(a, json.createObjectNode().put("id", ref)));
          if (detail.path("status").asText().equals("HELD")
              && detail.path("expires").asLong() > detail.path("serverTime").asLong())
            return of("items", List.of(detail));
        } catch (ResponseStatusException ex) {
          if (ex.getStatusCode().value() != 404) throw ex;
        }
        removeCart(a, ref);
      }
      return of("items", List.of());
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Cart unavailable");
    }
  }

  static boolean writeMethod(String method) {
    return !method.equals("GET");
  }
}

@Configuration
@EnableWebSocket
@ConditionalOnProperty(name = "unit", havingValue = "gateway")
class Updates extends TextWebSocketHandler implements WebSocketConfigurer {
  final Gateway gate;
  final Map<WebSocketSession, String> viewers = new ConcurrentHashMap<>();

  Updates(Gateway gateway) {
    gate = gateway;
  }

  public void registerWebSocketHandlers(WebSocketHandlerRegistry r) {
    r.addHandler(this, "/live").setAllowedOrigins(gate.origin);
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession ws) throws Exception {
    String token = gate.sid(ws.getHandshakeHeaders().getFirst("Cookie"));
    if (!gate.origin.equals(ws.getHandshakeHeaders().getOrigin()) || gate.session(token) == null) {
      ws.close(CloseStatus.POLICY_VIOLATION);
      return;
    }
    viewers.put(ws, token);
  }

  @Override
  public void afterConnectionClosed(WebSocketSession ws, CloseStatus status) {
    viewers.remove(ws);
  }

  @Scheduled(fixedDelay = 750)
  void tick() {
    var active = Map.copyOf(viewers);
    if (active.isEmpty()) return;
    var tokens = String.join(",", new HashSet<>(active.values()));
    var valid =
        new HashSet<>(
            gate.db.queryForList(
                "select sid from sessions where sid=any(string_to_array(?,',')) and expires>now()",
                String.class,
                tokens));
    var ids =
        active.keySet().stream()
            .map(ws -> ws.getUri().getQuery())
            .filter(id -> id != null && id.length() <= 100)
            .distinct()
            .toList();
    Map<String, String> versions = new HashMap<>();
    if (!ids.isEmpty()) {
      var values = gate.redis.mget(ids.stream().map(id -> "live:" + id).toArray(String[]::new));
      for (int i = 0; i < ids.size(); i++) versions.put(ids.get(i), values.get(i));
    }
    for (var entry : active.entrySet()) {
      var ws = entry.getKey();
      try {
        if (!valid.contains(entry.getValue())) {
          ws.close(CloseStatus.POLICY_VIOLATION);
          continue;
        }
        String id = ws.getUri().getQuery();
        if (id == null || id.length() > 100) {
          ws.close();
          continue;
        }
        String v = versions.get(id);
        if (v != null && !v.equals(ws.getAttributes().put("version", v)))
          ws.sendMessage(new TextMessage(gate.encode(of("show", id, "version", Long.valueOf(v)))));
      } catch (Exception ex) {
        try {
          ws.close();
        } catch (Exception ignored) {
        }
        viewers.remove(ws);
      }
    }
  }
}
