package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.JsonNode;
import com.stripe.net.Webhook;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

@RestController
@ConditionalOnProperty(name = "unit", havingValue = "payment")
class Payment extends Producer {
  final String secret = env("STRIPE_FIXTURE_SECRET", uid());

  final StripeCheckout stripe;

  Payment() {
    String mode = env("VV_PAYMENT", "simulator");
    if (!Set.of("simulator", "stripe").contains(mode)
        || ("production".equals(env("VV_ENV", "development")) && !"stripe".equals(mode)))
      throw new IllegalStateException("Production requires hosted checkout.");
    stripe = mode.equals("stripe") ? new StripeCheckout(this) : null;
  }

  @PostMapping("/checkout-url")
  public Object checkoutUrl(@RequestBody Command c) {
    c.actor().require("buyer");
    var rows =
        db.queryForList(
            "select checkout_url from attempts where ref=? and actor=? and checkout_url is not null"
                + " and status='PENDING' and hold_until>?",
            String.class,
            uuid(c.data(), "id"),
            c.actor().id(),
            now());
    return of("url", rows.isEmpty() ? "" : rows.getFirst());
  }

  @Scheduled(fixedDelay = 1500)
  void hosted() {
    if (stripe != null) stripe.run();
  }

  @PostMapping("/sales")
  public Object sales(@RequestBody Command command) {
    command.actor().require("operator");
    return of(
        "days",
        30,
        "items",
        db.queryForList(
            """
  select sale_day::text, event_id, city, currency, paid_count, refund_count,
         gross_paise, refund_paise, net_paise
    from sales_daily
   where sale_day between (now() at time zone 'Asia/Kolkata')::date-29 and (now() at time zone 'Asia/Kolkata')::date
   order by sale_day desc, city, event_id
"""));
  }

  @PostMapping("/intent")
  public Object intent(@RequestBody Event e) {
    return tx.execute(
        t -> {
          var d = e.payload();
          String ref = e.ref();
          if (e.kind().equals("REFUND")) {
            var p = one("select * from attempts where ref=? for update", ref);
            check(
                "PAID".equals(p.get("status")) && p.get("amount").equals(d.path("amount").asInt()),
                409,
                "Payment mismatch");
            if ("stripe".equals(p.get("mode"))) {
              check(stripe != null, 503, "Hosted payments unavailable.");
              stripe.enqueueRefund(ref);
            } else if (db.update("insert into refunds(ref) values(?) on conflict do nothing", ref)
                == 1)
              emit(
                  e.showId(),
                  e.version(),
                  "REFUNDED",
                  ref,
                  e.trace(),
                  of("actor", p.get("actor"), "amount", p.get("amount"), "currency", "INR"));
          } else {
            check(e.kind().equals("CHARGE"), 400, "Unexpected payment operation");
            String mode = str(d, "mode");
            check("stripe".equals(mode) == (stripe != null), 409, "Payment environment mismatch");
            long when =
                switch (mode) {
                  case "late" -> d.get("expires").asLong() + 1500;
                  case "slow" -> now() + 12000;
                  default -> now() + 600;
                };
            db.update(
                "insert into"
                    + " attempts(ref,show_id,actor,amount,currency,mode,trace,due,version,hold_until)"
                    + " values(?,?,?,?,?,?,?,to_timestamp(?/1000.0),?,?) on conflict do nothing",
                ref,
                e.showId(),
                str(d, "actor"),
                d.path("amount").asInt(),
                str(d, "currency"),
                mode,
                e.trace(),
                when,
                e.version(),
                d.path("expires").asLong());
          }
          return of("accepted", true);
        });
  }

  static String signature(String raw, String secret) {
    try {
      String ts = "" + System.currentTimeMillis() / 1000;
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      return "t="
          + ts
          + ",v1="
          + HexFormat.of()
              .formatHex(mac.doFinal((ts + "." + raw).getBytes(StandardCharsets.UTF_8)));
    } catch (Exception ex) {
      throw new IllegalStateException(ex);
    }
  }

  String fixture(Map<String, Object> a) {
    String ref = a.get("ref").toString();
    return encode(
        of(
            "id",
            "evt_" + ref,
            "object",
            "event",
            "type",
            a.get("mode").equals("decline")
                ? "payment_intent.payment_failed"
                : "payment_intent.succeeded",
            "data",
            of(
                "object",
                of(
                    "id",
                    "pi_" + ref,
                    "object",
                    "payment_intent",
                    "amount",
                    a.get("amount"),
                    "currency",
                    "inr",
                    "metadata",
                    of("hold", ref, "owner", a.get("actor"))))));
  }

  @PostMapping("/callback")
  public Object callback(
      @RequestBody String raw, @RequestHeader("Stripe-Signature") String signature) {
    check(stripe == null, 403, "Simulator disabled.");
    try {
      Webhook.constructEvent(raw, signature, secret);
    } catch (Exception e) {
      check(false, 400, "Invalid callback");
    }
    JsonNode j = read(raw), intent = j.path("data").path("object"), meta = intent.path("metadata");
    String ref = uuid(meta, "hold"), id = str(j, "id"), type = str(j, "type");
    check(
        Set.of("payment_intent.succeeded", "payment_intent.payment_failed").contains(type),
        400,
        "Unknown payment event");
    return tx.execute(
        t -> {
          var a = one("select * from attempts where ref=? for update", ref);
          check(
              !"stripe".equals(a.get("mode"))
                  && str(intent, "id").equals("pi_" + ref)
                  && a.get("actor").equals(str(meta, "owner"))
                  && intent.path("amount").isInt()
                  && a.get("amount").equals(intent.get("amount").asInt())
                  && "inr".equals(str(intent, "currency")),
              409,
              "Mismatched receipt");
          if (db.update("insert into receipts(id,ref) values(?,?) on conflict do nothing", id, ref)
              == 1) {
            String kind = type.endsWith("succeeded") ? "PAID" : "DECLINED";
            if (db.update(
                    "update attempts set status=? where ref=? and (status='PENDING' or"
                        + " (status='DECLINED' and ?='PAID'))",
                    kind,
                    ref,
                    kind)
                > 0)
              emit(
                  a.get("show_id").toString(),
                  (long) a.get("version"),
                  kind,
                  ref,
                  a.get("trace").toString(),
                  of("actor", a.get("actor"), "amount", a.get("amount"), "currency", "INR"));
          }
          return of("accepted", true);
        });
  }

  @Scheduled(fixedDelay = 330)
  void simulate() {
    if (stripe != null) return;
    for (var a :
        db.queryForList(
            "select * from attempts where status='PENDING' and mode<>'stripe' and due<=now() order"
                + " by due limit 30")) {
      var raw = fixture(a);
      callback(raw, signature(raw, secret));
    }
  }
}
