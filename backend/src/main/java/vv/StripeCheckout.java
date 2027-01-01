package vv;

import static java.util.Map.of;
import static vv.Core.*;

import com.stripe.model.Refund;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import java.util.*;

/** Only the payment service has the Stripe secret. Never trust the redirect as proof of payment. */
final class StripeCheckout {
  final Payment p;
  final String secret, origin;
  final boolean production;

  StripeCheckout(Payment p) {
    this(
        p,
        env("STRIPE_SECRET_KEY", ""),
        System.getenv("ORIGIN"),
        "production".equals(env("VV_ENV", "development")));
  }

  StripeCheckout(Payment p, String secret, String origin, boolean production) {
    this.p = p;
    this.secret = secret;
    this.origin = origin;
    this.production = production;
    if (!secret.startsWith(production ? "sk_live_" : "sk_test_") || !origin.startsWith("https://"))
      throw new IllegalStateException("Configure the Stripe key for this environment.");
  }

  RequestOptions options(String id) {
    var builder =
        RequestOptions.builder()
            .setApiKey(secret)
            .setConnectTimeout(2000)
            .setReadTimeout(3500)
            .setMaxNetworkRetries(0);
    if (id != null) builder.setIdempotencyKey(id);
    return builder.build();
  }

  void enqueueRefund(String ref) {
    p.db.update(
        "update attempts set returning_funds=true,due=now() where ref=? and mode='stripe' and"
            + " status='PAID' and not returning_funds and not exists(select 1 from refunds where"
            + " ref=?)",
        ref,
        ref);
  }

  void run() {
    var batch =
        p.db.queryForList(
            """
with next as (select ref from attempts where mode='stripe' and (status='PENDING' or returning_funds) and due<=now() order by due limit 6 for update skip locked)
update attempts a set due=now()+interval '45 seconds' from next where a.ref=next.ref returning a.*
""");
    for (var a : batch) {
      String ref = (String) a.get("ref");
      try {
        if ((boolean) a.get("returning_funds")) refund(a, ref);
        else reconcile(a, ref);
        p.db.update("update attempts set due=now()+interval '5 seconds' where ref=?", ref);
      } catch (Exception e) {
        p.metrics.counter("vv.stripe.reconcile.failed").increment();
      }
    }
  }

  static void verify(Session s, String ref, int amount, boolean prod) {
    check(
        Boolean.valueOf(prod).equals(s.getLivemode())
            && ref.equals(s.getClientReferenceId())
            && "payment".equals(s.getMode())
            && "inr".equals(s.getCurrency())
            && Long.valueOf(amount).equals(s.getAmountTotal()),
        409,
        "Stripe receipt mismatch");
  }

  void reconcile(Map<String, Object> a, String ref) throws Exception {
    String session = (String) a.get("checkout_id");
    int amount = (int) a.get("amount");
    boolean elapsed = System.currentTimeMillis() >= (long) a.get("hold_until");
    if (session == null) {
      if (elapsed) {
        settle(a, "DECLINED", null);
        return;
      }
      var s =
          Session.create(
              of(
                  "mode",
                  "payment",
                  "client_reference_id",
                  ref,
                  "payment_method_types",
                  List.of("card"),
                  "line_items",
                  List.of(
                      of(
                          "quantity",
                          1,
                          "price_data",
                          of(
                              "currency",
                              "inr",
                              "unit_amount",
                              amount,
                              "product_data",
                              of("name", "VenueVerse tickets")))),
                  "success_url",
                  origin + "/?payment=return",
                  "cancel_url",
                  origin + "/?payment=cancel"),
              options("vv-checkout-" + ref));
      verify(s, ref, amount, production);
      check(
          s.getUrl() != null && s.getUrl().startsWith("https://checkout.stripe.com/"),
          409,
          "Invalid checkout destination");
      p.db.update(
          "update attempts set checkout_id=?,checkout_url=? where ref=? and checkout_id is null",
          s.getId(),
          s.getUrl(),
          ref);
      return;
    }
    var s = Session.retrieve(session, options(null));
    verify(s, ref, amount, production);
    if (elapsed && "open".equals(s.getStatus())) s = s.expire(options("vv-expire-" + ref));
    verify(s, ref, amount, production);
    if ("complete".equals(s.getStatus())
        && "paid".equals(s.getPaymentStatus())
        && s.getPaymentIntent() != null) settle(a, "PAID", s.getPaymentIntent());
    else if ("expired".equals(s.getStatus())) settle(a, "DECLINED", null);
  }

  void settle(Map<String, Object> a, String kind, String intent) {
    p.tx.executeWithoutResult(
        t -> {
          if (p.db.update(
                  "update attempts set status=?,provider_intent=?,checkout_url=null where ref=? and"
                      + " status='PENDING'",
                  kind,
                  intent,
                  a.get("ref"))
              == 1) {
            if (intent != null)
              p.db.update("insert into receipts(id,ref) values(?,?)", intent, a.get("ref"));
            outcome(a, kind);
          }
        });
  }

  void refund(Map<String, Object> a, String ref) throws Exception {
    String id = (String) a.get("refund_id"), intent = (String) a.get("provider_intent");
    var r =
        id == null
            ? Refund.create(
                of("payment_intent", intent, "amount", a.get("amount")),
                options("vv-return-" + ref))
            : Refund.retrieve(id, options(null));
    check(
        intent.equals(r.getPaymentIntent())
            && "inr".equals(r.getCurrency())
            && r.getAmount().intValue() == (int) a.get("amount"),
        409,
        "Refund mismatch");
    p.db.update("update attempts set refund_id=? where ref=?", r.getId(), ref);
    if ("succeeded".equals(r.getStatus())) {
      p.tx.executeWithoutResult(
          t -> {
            if (p.db.update("insert into refunds(ref) values(?) on conflict do nothing", ref) == 1)
              outcome(a, "REFUNDED");
            p.db.update("update attempts set returning_funds=false where ref=?", ref);
          });
    } else if (!"pending".equals(r.getStatus()))
      p.metrics.counter("vv.stripe.reconcile.failed").increment();
  }

  void outcome(Map<String, Object> a, String kind) {
    p.emit(
        a.get("show_id").toString(),
        (long) a.get("version"),
        kind,
        a.get("ref").toString(),
        a.get("trace").toString(),
        of("actor", a.get("actor"), "amount", a.get("amount"), "currency", "INR"));
  }
}
