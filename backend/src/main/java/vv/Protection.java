package vv;

import static java.util.Map.of;
import static vv.Core.*;

import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.*;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class Protection {
  final Gateway g;
  final Passkeys keys;
  final boolean local = "development".equals(env("VV_ENV", "development"));
  final String mail = env("RESEND_API_KEY", ""),
      site = env("TURNSTILE_SITE_KEY", ""),
      bot = env("TURNSTILE_SECRET", "");
  final String host;
  final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
  final ThreadPoolExecutor delivery =
      new ThreadPoolExecutor(
          1, 3, 10, TimeUnit.SECONDS, new ArrayBlockingQueue<>(100), Thread.ofVirtual().factory());

  Protection(Gateway gate) {
    g = gate;
    host = URI.create(g.origin).getHost();
    if (!Set.of("development", "testing", "production").contains(env("VV_ENV", "development"))
        || !g.origin.startsWith("https://")
        || (local && !Set.of("localhost", "127.0.0.1").contains(host))
        || (!local
            && (mail.isBlank()
                || env("MAIL_FROM", "").isBlank()
                || site.isBlank()
                || bot.isBlank()
                || !env("REDIS_URL", "").contains("@"))))
      throw new IllegalStateException(
          "Configure HTTPS origin, authenticated Redis, mail and bot protection for hosted use.");
    keys = new Passkeys(g);
  }

  String send(String url, Object data, String bearer) throws Exception {
    var req =
        HttpRequest.newBuilder(URI.create(url))
            .timeout(Duration.ofSeconds(5))
            .header("Content-Type", "application/json");
    if (bearer != null) req.header("Authorization", "Bearer " + bearer);
    var r =
        http.send(
            req.POST(HttpRequest.BodyPublishers.ofString(g.encode(data))).build(),
            HttpResponse.BodyHandlers.ofString());
    if (r.statusCode() / 100 != 2) throw new java.io.IOException();
    return r.body();
  }

  void challenge(HttpServletRequest req) {
    if (local && bot.isBlank()) return;
    String proof = req.getHeader("X-Challenge");
    check(proof != null && proof.length() <= 2048, 403, "Complete the security check.");
    boolean valid = false;
    try {
      var data =
          g.read(
              send(
                  "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                  of("secret", bot, "response", proof),
                  null));
      valid =
          data.path("success").asBoolean()
              && host.equals(data.path("hostname").asText())
              && "account".equals(data.path("action").asText());
    } catch (Exception e) {
      check(false, 503, "Security check unavailable.");
    }
    check(valid, 403, "Repeat the security check.");
  }

  void message(String email, String subject, String body) {
    if (email == null) return;
    try {
      delivery.execute(
          () -> {
            try {
              var note =
                  of(
                      "from",
                      env("MAIL_FROM", "local"),
                      "to",
                      List.of(email),
                      "subject",
                      "VenueVerse · " + subject,
                      "text",
                      body);
              if (local) {
                var dir = Path.of(env("VV_MAIL_DIR", "/tmp/vv-mail"));
                Files.createDirectories(
                    dir,
                    PosixFilePermissions.asFileAttribute(
                        PosixFilePermissions.fromString("rwx------")));
                var path =
                    Files.createTempFile(
                        dir,
                        "notice-",
                        ".json",
                        PosixFilePermissions.asFileAttribute(
                            PosixFilePermissions.fromString("rw-------")));
                Files.writeString(path, g.encode(note));
              } else send("https://api.resend.com/emails", note, mail);
            } catch (Exception e) {
              g.metrics.counter("vv.notice.failed").increment();
            }
          });
    } catch (RejectedExecutionException full) {
      g.metrics.counter("vv.notice.failed").increment();
    }
  }

  void alert(String reason) {
    g.metrics.counter("vv.security.alert", "event", reason).increment();
    var to = env("SECURITY_ALERT_EMAIL", "");
    if (!to.isBlank()
        && g.redis.set(
                "vv:alert:" + reason,
                "1",
                redis.clients.jedis.params.SetParams.setParams().nx().ex(60))
            != null) message(to, "Security alert", reason + ". Check the private audit log.");
  }

  void notifyLogin(String email, String role) {
    message(
        email,
        "New sign-in",
        "A "
            + role
            + " signed in at "
            + java.time.Instant.now()
            + ". If this wasn't you, reset your password and review your devices.");
  }

  String device() {
    var attrs =
        (org.springframework.web.context.request.ServletRequestAttributes)
            org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
    if (attrs == null) return "Browser";
    String ua = Objects.toString(attrs.getRequest().getHeader("User-Agent"), "");
    return (ua.contains("Edg/")
            ? "Edge"
            : ua.contains("Firefox/")
                ? "Firefox"
                : ua.contains("Chrome/") ? "Chrome" : ua.contains("Safari/") ? "Safari" : "Browser")
        + (ua.contains("Android")
            ? " · Android"
            : ua.contains("iPhone")
                ? " · iPhone"
                : ua.contains("Windows")
                    ? " · Windows"
                    : ua.contains("Macintosh") ? " · Mac" : ua.contains("Linux") ? " · Linux" : "");
  }

  boolean locked() {
    return g.db.queryForObject("select lockdown from controls", Boolean.class);
  }

  Object settings() {
    return of(
        "local",
        local,
        "site",
        site,
        "locked",
        locked(),
        "hostedPayment",
        "stripe".equals(env("VV_PAYMENT", "simulator")));
  }

  void issue(String purpose, String email, String binding) {
    g.throttle("mail:" + Accounts.fingerprint(email), 3);
    String code = Accounts.secret().substring(0, 22);
    g.redis.setex("vv:" + purpose + ":" + Accounts.fingerprint(code), 600, binding);
    message(
        email,
        purpose.equals("verify") ? "Verify email" : "Reset password",
        "Your single-use code expires in 10 minutes. Never share it.\n\n" + code);
  }

  void consume(String purpose, String binding, ObjectNode j) {
    String key = "vv:" + purpose + ":" + Accounts.fingerprint(str(j, "code"));
    check(binding.equals(g.redis.getDel(key)), 400, "Invalid or expired code.");
  }

  Object route(
      String path,
      HttpServletRequest req,
      HttpServletResponse res,
      Actor a,
      String token,
      Map<String, Object> s,
      ObjectNode j) {
    String id = a.id(), email = (String) s.get("email");
    boolean verified = Boolean.TRUE.equals(s.get("verified"));
    if (req.getMethod().equals("GET")) {
      if (path.equals("config")) return settings();
      a.require("buyer");
      check(path.equals("devices"), 404, "Unknown operation");
      return of(
          "verified",
          verified,
          "sessions",
          g.db.queryForList(
              "select device::text id,device_label label,privilege,issued,sid=? as current from"
                  + " sessions where actor=? and expires>now() order by issued desc",
              token,
              id),
          "keys",
          g.db.queryForList(
              "select device::text id,created from passkeys where owner_id=? and not disabled order"
                  + " by created",
              id),
          "avatar",
          Objects.requireNonNullElse(
              g.db.queryForObject("select avatar from accounts where id=?", byte[].class, id),
              new byte[0]));
    }
    check(req.getMethod().equals("POST"), 405, "POST required");
    if (path.equals("lockdown")) {
      a.require("operator");
      fields(j, "enabled");
      check(j.path("enabled").isBoolean(), 400, "Choose on or off");
      boolean enabled = j.get("enabled").asBoolean();
      g.db.update("update controls set lockdown=?", enabled);
      g.audit(id, "lockdown-" + enabled, 200, a.trace());
      alert("lockdown-" + enabled);
      return settings();
    }
    if (path.equals("forgot") || path.equals("reset")) {
      a.require("guest");
      String addr = Accounts.email(j);
      g.limitLogin(req, path, addr);
      boolean forgot = path.equals("forgot");
      if (forgot) {
        fields(j, "email");
        challenge(req);
      } else fields(j, "email", "code", "newPassword");
      var rows =
          g.db.queryForList(
              "select id,password_hash from accounts where email in (?,?)",
              g.accounts.contacts.index(addr),
              addr);
      if (forgot) {
        g.throttle("forgot:" + Accounts.fingerprint(addr), 3);
        if (!rows.isEmpty())
          issue(
              "reset",
              addr,
              rows.getFirst().get("id")
                  + ":"
                  + Accounts.fingerprint(rows.getFirst().get("password_hash").toString()));
        return of("accepted", true);
      }
      check(!rows.isEmpty(), 400, "Invalid or expired code.");
      var user = rows.getFirst();
      String owner = user.get("id").toString(), hash = user.get("password_hash").toString();
      String pass = Accounts.password(j, "newPassword", addr, true);
      consume("reset", owner + ":" + Accounts.fingerprint(hash), j);
      String next = g.staff.hash(pass);
      var revoked =
          g.tx.execute(
              t -> {
                check(
                    g.db.update(
                            "update accounts set password_hash=?,verified=true where id=? and"
                                + " password_hash=?",
                            next,
                            owner,
                            hash)
                        == 1,
                    409,
                    "Account changed.");
                g.db.update("update passkeys set disabled=true where owner_id=?", owner);
                g.audit(owner, "password-reset", 200, a.trace());
                return g.db.queryForList(
                    "delete from sessions where actor=? returning sid", String.class, owner);
              });
      revoked.forEach(g::forget);
      message(
          addr, "Password reset", "All devices were signed out and existing passkeys disabled.");
      return of("reset", true);
    }
    if (Set.of("login-start", "login-finish", "staff-start", "staff-finish").contains(path)) {
      a.require("guest");
      g.throttle("passkey:" + req.getRemoteAddr(), 30);
      boolean staff = path.startsWith("staff");
      if (path.endsWith("start")) {
        fields(j);
        return keys.start(token, id, false, staff);
      }
      fields(j, "credential", "password");
      var v = keys.finish(token, id, j.get("credential"), false, staff);
      var row =
          g.one(
              "select a.*,e.privilege,e.assignment from accounts a left join employees e on"
                  + " e.owner_id=a.id and e.credential=? where a.id=? and a.verified",
              v.credential(),
              v.actor());
      String address = g.accounts.contacts.address(row);
      String role = staff ? (String) row.get("privilege") : "buyer";
      check(role != null, 403, "Staff assignment required.");
      if (staff) {
        g.limitLogin(req, "staff", address);
        g.accounts.verify(g.db, address, Accounts.password(j, "password", address, false));
      }
      var result =
          g.login(
              token,
              () -> {
                g.accounts.identify(g.db, address, (String) row.get("password_hash"), false);
                check(
                    !g.db
                        .queryForList(
                            "select 1 from passkeys where credential=? and owner_id=? and not"
                                + " disabled for share",
                            v.credential(),
                            v.actor())
                        .isEmpty(),
                    403,
                    "Passkey unavailable.");
                return v.actor();
              },
              role,
              staff ? (String) row.get("assignment") : null,
              res,
              a.trace());
      notifyLogin(address, role);
      return result;
    }
    a.require("buyer");
    switch (path) {
      case "verify-send" -> {
        fields(j);
        issue("verify", email, id + ":" + token);
      }
      case "verify" -> {
        fields(j, "code");
        consume("verify", id + ":" + token, j);
        g.db.update("update accounts set verified=true where id=?", id);
      }
      case "revoke" -> {
        fields(j, "device");
        String target = str(j, "device");
        check(target.equals("others") || target.matches("[a-f0-9-]{36}"), 400, "Invalid device");
        var rows =
            g.db.queryForList(
                "delete from sessions where actor=? and sid<>? and (?='others' or device::text=?)"
                    + " returning sid",
                String.class,
                id,
                token,
                target,
                target);
        rows.forEach(g::forget);
      }
      case "avatar" -> {
        fields(j, "image");
        var data = Avatar.clean(j.path("image").asText());
        g.db.update("update accounts set avatar=? where id=?", data, id);
      }
      case "add-start" -> {
        fields(j);
        check(verified, 403, "Verify your email first.");
        return keys.start(token, id, true, false);
      }
      case "add-finish", "remove" -> {
        check(verified, 403, "Verify your email first.");
        g.limitLogin(req, path, email);
        String hash =
            g.accounts.verify(g.db, email, Accounts.password(j, "password", email, false));
        g.tx.executeWithoutResult(
            t -> {
              g.accounts.identify(g.db, email, hash, false);
              if (path.equals("remove")) {
                fields(j, "password", "device");
                check(
                    g.db.update(
                            "update passkeys set disabled=true where device::text=? and owner_id=?"
                                + " and not disabled",
                            uuid(j, "device"),
                            id)
                        == 1,
                    404,
                    "Unknown passkey");
              } else {
                fields(j, "credential", "password");
                keys.finish(token, id, j.get("credential"), true, false);
              }
            });
        message(
            email,
            "Passkeys changed",
            "A passkey was "
                + (path.equals("remove") ? "removed." : "added.")
                + " Review your account if this was unexpected.");
      }
      default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown operation");
    }
    g.audit(id, "security-" + path, 200, a.trace());
    return of("ok", true);
  }
}
