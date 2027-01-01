package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.*;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.net.http.HttpRequest;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
@EnableScheduling
public class VenueVerse {
  public static void main(String[] args) {
    // Retire idle pooled connections well before Tomcat closes them.
    System.setProperty("jdk.httpclient.keepalive.timeout", "10");
    SpringApplication.run(VenueVerse.class, args);
  }

  @Bean
  @org.springframework.core.annotation.Order(0)
  Guard guard() {
    return new Guard();
  }
}

class Guard extends OncePerRequestFilter {
  @Autowired MeterRegistry metrics;
  @Autowired io.micrometer.tracing.Tracer tracer;
  private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(Guard.class);

  static String route(String path) {
    if (path.matches("/api/shows/[^/]+/seats")) return "inventory";
    String[] parts = path.split("/");
    if (parts.length > 2
        && Set.of(
                "cart",
                "sales",
                "auth",
                "security",
                "queue",
                "refunds",
                "session",
                "bookings",
                "checkout",
                "shows",
                "operator",
                "holds",
                "scans")
            .contains(parts[2])) return parts[2];
    return "other";
  }

  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    String path = req.getRequestURI(), unit = System.getenv("UNIT");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src"
            + " https://challenges.cloudflare.com; font-src 'self' data:; style-src 'self'"
            + " 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'"
            + " https://challenges.cloudflare.com "
            + System.getenv("ORIGIN").replace("https:", "wss:")
            + "; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
    if ("production".equals(System.getenv("VV_ENV")))
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    if (req.getContentLengthLong() > 65536 || req.getHeader("Transfer-Encoding") != null) {
      res.setStatus(413);
      return;
    }
    if (path.startsWith("/actuator/health")) {
      chain.doFilter(req, res);
      return;
    }
    if (path.startsWith("/actuator") || !"gateway".equals(unit)) {
      String key =
          path.startsWith("/actuator")
              ? "METRICS_KEY"
              : (path.equals("/sales") || path.equals("/checkout-url"))
                  ? "REPORT_KEY"
                  : path.startsWith("/v/")
                      ? "GATEWAY_KEY"
                      : path.equals("/snapshot") ? "CATALOG_KEY" : "WORKER_KEY";
      String expect = System.getenv(key);
      if (expect == null || expect.length() < 16 || !expect.equals(req.getHeader("X-Service"))) {
        res.setStatus(403);
        return;
      }
    }
    if (!path.startsWith("/api/")) {
      chain.doFilter(req, res);
      return;
    }
    var span = tracer.currentSpan();
    String trace = span == null ? Core.uid() : span.context().traceId();
    res.setHeader("X-Trace-Id", trace);
    long start = System.nanoTime();
    String route = route(path);
    boolean done = false;
    try {
      chain.doFilter(req, res);
      done = true;
    } finally {
      long ns = System.nanoTime() - start;
      int status = done ? res.getStatus() : 500;
      metrics
          .timer("vv.api.latency", "route", route, "outcome", status / 100 + "xx")
          .record(ns, java.util.concurrent.TimeUnit.NANOSECONDS);
      log.atInfo()
          .addKeyValue("route", route)
          .addKeyValue("status", status)
          .addKeyValue("duration_ms", ns / 1_000_000.0)
          .addKeyValue("request_id", trace)
          .log("api.completed");
    }
  }
}

@RestControllerAdvice
class Errors {
  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<?> known(ResponseStatusException e) {
    return ResponseEntity.status(e.getStatusCode())
        .body(of("error", Objects.toString(e.getReason(), "Request rejected")));
  }

  @ExceptionHandler({
    IllegalArgumentException.class,
    org.springframework.http.converter.HttpMessageNotReadableException.class,
    org.springframework.web.bind.ServletRequestBindingException.class
  })
  ResponseEntity<?> invalid(Exception e) {
    return ResponseEntity.badRequest().body(of("error", "Invalid request"));
  }

  @ExceptionHandler(org.springframework.dao.DataAccessException.class)
  ResponseEntity<?> db(Exception e) {
    return ResponseEntity.status(503)
        .header("Retry-After", "2")
        .body(of("error", "Inventory busy. Retry the same request."));
  }
}

record Actor(String id, String role, String trace, String assignment) {
  void require(String expected) {
    Core.check(expected.equals(role), 403, "Access denied");
  }
}

record Command(Actor actor, JsonNode data) {}

record Event(
    String id,
    String showId,
    long version,
    String kind,
    String ref,
    String trace,
    JsonNode payload) {}

abstract class Core {
  @Autowired JdbcTemplate db;
  @Autowired TransactionTemplate tx;
  @Autowired ObjectMapper json;
  @Autowired MeterRegistry metrics;

  static String uid() {
    return UUID.randomUUID().toString();
  }

  static String env(String name, String def) {
    return System.getenv().getOrDefault(name, def);
  }

  static void check(boolean ok, int code, String msg) {
    if (!ok) throw new ResponseStatusException(HttpStatus.valueOf(code), msg);
  }

  static void fields(JsonNode data, String... names) {
    check(data != null && data.isObject(), 400, "Expected JSON object");
    Set<String> allowed = Set.of(names);
    data.fieldNames().forEachRemaining(k -> check(allowed.contains(k), 400, "Unexpected field"));
  }

  static String str(JsonNode j, String k) {
    String s = j.path(k).textValue();
    check(s != null && !s.isBlank() && s.length() <= 150, 400, "Missing or invalid " + k);
    return s;
  }

  static String uuid(JsonNode j, String k) {
    String s = str(j, k);
    check(UUID.fromString(s).toString().equals(s), 400, "Invalid ID");
    return s;
  }

  String encode(Object o) {
    try {
      return json.writeValueAsString(o);
    } catch (Exception e) {
      throw new IllegalArgumentException();
    }
  }

  JsonNode read(String s) {
    try {
      return json.readTree(s);
    } catch (Exception e) {
      throw new IllegalArgumentException();
    }
  }

  Map<String, Object> one(String sql, Object... args) {
    var rows = db.queryForList(sql, args);
    check(rows.size() == 1, 404, "Record unavailable");
    return rows.getFirst();
  }

  long now() {
    return db.queryForObject(
        "select floor(extract(epoch from clock_timestamp())*1000)::bigint", Long.class);
  }

  static final HttpClient client =
      HttpClient.newBuilder()
          .connectTimeout(Duration.ofSeconds(2))
          .version(HttpClient.Version.HTTP_1_1)
          .build();
  @Autowired io.micrometer.tracing.Tracer tracer;
  @Autowired io.micrometer.tracing.propagation.Propagator propagation;
  private final Map<String, Circuit> circuits = new java.util.concurrent.ConcurrentHashMap<>();
  private final Map<String, java.util.concurrent.atomic.AtomicInteger> rounds =
      new java.util.concurrent.ConcurrentHashMap<>();

  JsonNode post(String unit, String path, Object body) {
    String[] hosts = env(unit.toUpperCase() + "_URL", "http://" + unit + ":8080").split(",");
    int first =
        Math.floorMod(
            rounds
                .computeIfAbsent(unit, k -> new java.util.concurrent.atomic.AtomicInteger())
                .getAndIncrement(),
            hosts.length);
    String payload = encode(body);
    long deadline = System.nanoTime() + 6_000_000_000L;
    boolean readOnly = Set.of("/v/seats", "/v/history", "/v/browse", "/v/detail").contains(path);
    int attempts = readOnly ? Math.max(2, hosts.length) : hosts.length;
    for (int n = 0; n < attempts; n++) {
      int index = (first + n) % hosts.length;
      String host = hosts[index].trim();
      Circuit circuit = circuits.computeIfAbsent(host, k -> new Circuit());
      long left = deadline - System.nanoTime();
      if (left <= 0) break;
      long permit = circuit.permit(System.nanoTime());
      if (permit < 0) {
        metrics
            .counter("vv.circuit.skipped", "unit_target", unit, "replica", "" + index)
            .increment();
        continue;
      }
      var span =
          tracer
              .spanBuilder()
              .name(unit + " " + path)
              .kind(io.micrometer.tracing.Span.Kind.CLIENT)
              .start();
      boolean healthy = false;
      try (var scope = tracer.withSpan(span)) {
        var builder =
            HttpRequest.newBuilder(URI.create(host + path))
                .timeout(Duration.ofNanos(left))
                .header("Content-Type", "application/json")
                .header(
                    "X-Service",
                    System.getenv(
                        (path.equals("/sales") || path.equals("/checkout-url"))
                            ? "REPORT_KEY"
                            : System.getenv("UNIT").toUpperCase() + "_KEY"))
                .POST(HttpRequest.BodyPublishers.ofString(payload));
        propagation.inject(span.context(), builder, (b, k, v) -> b.header(k, v));
        var result = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        span.tag("http.response.status_code", Integer.toString(result.statusCode()));
        if (result.statusCode() >= 500) {
          if (readOnly) continue;
          break;
        }
        JsonNode answer = read(result.body());
        healthy = true;
        check(
            result.statusCode() < 400,
            result.statusCode(),
            answer.path("error").asText("Request rejected"));
        return answer;
      } catch (ConnectException e) {
        span.error(e);
        // No connection was established, even a write can be tried elsewhere.
        continue;
      } catch (IOException e) {
        span.error(e);
        if (readOnly) continue;
        // The peer may have committed the write before the connection failed.
        break;
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        break;
      } finally {
        circuit.complete(permit, healthy, System.nanoTime());
        metrics
            .counter(
                "vv.upstream",
                "unit_target",
                unit,
                "replica",
                "" + index,
                "result",
                healthy ? "ok" : "failed")
            .increment();
        span.end();
      }
    }
    throw new ResponseStatusException(
        HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable");
  }
}

abstract class Producer extends Core {
  void emit(String show, long version, String kind, String ref, String trace, Object payload) {
    db.update(
        "insert into outbox(id,show_id,version,kind,ref,trace,payload) values(?,?,?,?,?,?,?) on"
            + " conflict do nothing",
        uid(),
        show,
        version,
        kind,
        ref,
        trace,
        encode(payload));
  }

  @PostMapping("/pull")
  public List<Event> pull() {
    return db.query(
        "with next as (select id from outbox where not sent and tries<12 and due<=now() order by"
            + " created limit 32 for update skip locked) update outbox o set due=now()+interval '15"
            + " seconds',tries=tries+1 from next where o.id=next.id returning o.*",
        (r, i) ->
            new Event(
                r.getString("id"),
                r.getString("show_id"),
                r.getLong("version"),
                r.getString("kind"),
                r.getString("ref"),
                r.getString("trace"),
                read(r.getString("payload"))));
  }

  @PostMapping("/ack-batch")
  public Object ackBatch(@RequestBody JsonNode items) {
    check(items.isArray() && items.size() <= 32, 400, "Invalid batch");
    db.update(
        """
update outbox o set sent=o.sent or a.ok, due=now()+least(120,power(2,o.tries))*interval '1 second'
from jsonb_to_recordset(cast(? as jsonb)) as a(id text,ok boolean) where o.id=a.id
""",
        encode(items));
    return of("ack", true);
  }

  @PostMapping("/ack")
  public Object ack(@RequestBody JsonNode j) {
    db.update(
        "update outbox set sent=sent or ?, due=now()+least(120,power(2,tries))*interval '1 second'"
            + " where id=?",
        j.path("ok").asBoolean(),
        uuid(j, "id"));
    return of("ack", true);
  }
}
