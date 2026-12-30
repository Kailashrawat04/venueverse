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
  final Staff staff = new Staff();
  final String origin = System.getenv("ORIGIN");
  static final String COOKIE = "__Host-vv";

  String sid(String cookies) {
    if (cookies != null)
      for (String c : cookies.split(";"))
        if (c.strip().startsWith(COOKIE + "=")) return c.strip().substring(COOKIE.length() + 1);
    return "";
  }

  Map<String, Object> session(String token) {
    var rows = db.queryForList("select * from sessions where sid=? and expires>now()", token);
    return rows.isEmpty() ? null : rows.getFirst();
  }

  void throttle(String k, long max) {
    try {
      String key = "limit:" + k + ":" + System.currentTimeMillis() / 60000;
      long n =
          (Long)
              redis.eval(
                  "local count=redis.call('INCR',KEYS[1]); if count==1 then"
                      + " redis.call('EXPIRE',KEYS[1],70) end; return count",
                  List.of(key),
                  List.of());
      check(n <= max, 429, "Too many requests. Wait a minute.");
    } catch (redis.clients.jedis.exceptions.JedisException ex) {
      check(false, 503, "Admission paused");
    }
  }

  Object login(String prev, String actor, String role, String assignment, HttpServletResponse res) {
    String token = uid(), csrf = uid();
    db.update("delete from sessions where sid=? or expires<now()", prev);
    db.update(
        "insert into sessions values(?,?,?,?,now()+interval '45 minutes',?)",
        token,
        actor,
        role,
        csrf,
        assignment);
    res.setHeader(
        "Set-Cookie",
        COOKIE + "=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2700");
    return info(session(token));
  }

  Object info(Map<String, Object> s) {
    String token = s.get("sid").toString(), admit = uid();
    try {
      redis.setex("pass:" + token + ":" + admit, 180, "1");
    } catch (redis.clients.jedis.exceptions.JedisException e) {
      check(false, 503, "Waiting room temporarily closed");
    }
    return of(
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
        return s == null ? login(token, uid(), "buyer", null, res) : info(s);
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
      if (method.equals("POST") && path.equals("/session")) {
        fields(j, "role", "pin", "show");
        String role = str(j, "role");
        if (role.equals("buyer")) return login(token, uid(), "buyer", null, res);
        throttle("login:" + req.getRemoteAddr(), 15);
        boolean op = role.equals("operator");
        String show = str(j, "show");
        check(
            (op || role.equals("scanner")) && staff.matches(op, str(j, "pin")),
            403,
            "Invalid staff access");
        db.update(
            "insert into audit(actor,operation,outcome,trace) values(?,?,200,?)",
            actor,
            "login-" + role,
            trace);
        return login(token, "local-" + role, role, op ? null : show, res);
      }
      if (method.equals("DELETE") && path.equals("/session")) {
        db.update("delete from sessions where sid=?", token);
        res.setHeader(
            "Set-Cookie", COOKIE + "=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
        return of("signedOut", true);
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
        return post("booking", "/v/browse", new Command(a, j));
      }
      if (method.equals("POST") && path.equals("/shows")) {
        a.require("operator");
        return post("catalog", "/v/prepare", new Command(a, j));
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
        target = "scan";
      } else if (path.equals("/operator") && method.equals("POST")) {
        a.require("operator");
        target = "admin";
      } else throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown endpoint");
      var result = post("booking", "/v/" + target, new Command(a, j));
      if (target.equals("checkout") && result.path("status").asText().equals("PENDING"))
        res.setStatus(202);
      return result;
    } catch (ResponseStatusException e) {
      if (e.getStatusCode().value() == 429 || e.getStatusCode().value() == 503)
        res.setHeader("Retry-After", "3");
      if (writeMethod(method))
        db.update(
            "insert into audit(actor,operation,outcome,trace) values(?,?,?,?)",
            actor,
            method,
            e.getStatusCode().value(),
            trace);
      throw e;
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
