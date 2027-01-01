package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.JsonNode;
import java.sql.Timestamp;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@ConditionalOnProperty(name = "unit", havingValue = "booking")
class Booking extends Producer {
  final JsonNode layouts, schedule;
  private final redis.clients.jedis.JedisPooled cache =
      new redis.clients.jedis.JedisPooled(
          java.net.URI.create(env("REDIS_URL", "redis://redis:6379")));

  Booking() throws Exception {
    try (var in = getClass().getResourceAsStream("/venues.json")) {
      var data = new com.fasterxml.jackson.databind.ObjectMapper().readTree(in);
      layouts = data.get("layouts");
      schedule = data.get("schedule");
    }
  }

  <T> T atomic(Supplier<T> operation) {
    for (int attempt = 0; ; attempt++)
      try {
        return tx.execute(
            t -> {
              db.execute("set local lock_timeout = '1800ms'");
              return operation.get();
            });
      } catch (PessimisticLockingFailureException ex) {
        if (attempt >= 2) throw ex;
        try {
          Thread.sleep(ThreadLocalRandom.current().nextInt(20, 100) * (attempt + 1));
        } catch (InterruptedException ie) {
          Thread.currentThread().interrupt();
          throw ex;
        }
      }
  }

  @PostMapping("/snapshot")
  public Object snapshot(@RequestBody JsonNode j) {
    return atomic(
        () -> {
          String show = str(j, "show"), kind = str(j, "kind");
          if (db.update(
                  "insert into shows(id,kind,starts,layout) values(?,?,to_timestamp(?),?) on"
                      + " conflict do nothing",
                  show,
                  kind,
                  j.get("start").asLong(),
                  j.get("layout").asInt())
              == 1) {
            List<Object[]> rows = new ArrayList<>();
            for (var s : layouts.get(kind)) {
              String band = str(s, "band");
              rows.add(
                  new Object[] {
                    show,
                    str(s, "id"),
                    band,
                    j.get("prices").path(band).asInt(s.get("price").asInt()),
                    s.get("accessible").asBoolean()
                  });
            }
            db.batchUpdate(
                "insert into inventory(show_id,seat,band,price,accessible) values (?,?,?,?,?)",
                rows);
          }
          return of("ready", true);
        });
  }

  Map<String, Object> show(String id) {
    var s = one("select * from shows where id=? for key share", id);
    check(
        !(boolean) s.get("cancelled") && time(s, "starts") > now(),
        409,
        "Show closed or cancelled");
    return s;
  }

  static long time(Map<String, Object> row, String col) {
    return ((Timestamp) row.get(col)).getTime();
  }

  long change(String show, String trace, String kind, String ref, Object payload) {
    long v =
        db.queryForObject(
            "update shows set version=version+1 where id=? returning version", Long.class, show);
    emit(show, v, kind, ref, trace, payload);
    return v;
  }

  @PostMapping("/v/seats")
  public Object state(@RequestBody Command c) {
    String id = str(c.data(), "show");
    var head =
        one(
            """
            select version,layout,cancelled,starts<=statement_timestamp() as closed,
            floor(extract(epoch from statement_timestamp())*1000)::bigint as "serverTime"
            from shows where id=?
            """,
            id);
    String key = "vv:map:" + id + ":" + head.get("version");
    boolean online = true;
    try {
      String item = cache.get(key);
      if (item != null) {
        int split = item.indexOf('|');
        if (split > 0 && (long) head.get("serverTime") < Long.parseLong(item.substring(0, split))) {
          head.put("inventory", item.substring(split + 1));
          metrics.counter("vv.map.cache", "result", "hit").increment();
          return head;
        }
      }
    } catch (redis.clients.jedis.exceptions.JedisException | NumberFormatException ex) {
      metrics.counter("vv.map.cache", "result", "fallback").increment();
      online = false;
    }
    metrics.counter("vv.map.cache", "result", "miss").increment();
    // The fill and its version must come from the same snapshot. Old fills cannot replace newer
    // keys.
    var result =
        one(
            """
select s.version,s.layout,s.cancelled,s.starts<=statement_timestamp() as closed,
floor(extract(epoch from statement_timestamp())*1000)::bigint as "serverTime",
floor(extract(epoch from least(statement_timestamp()+interval '20 seconds',
 min(o.expires) filter(where o.status in ('HELD','PENDING') and o.expires>statement_timestamp())))*1000)::bigint deadline,
json_agg(json_build_array(i.seat,i.price,
 case when s.cancelled or i.blocked then 'BLOCKED' when o.status='CONFIRMED' then 'SOLD'
   when o.status in ('HELD','PENDING') and o.expires>statement_timestamp() then 'HELD'
   else 'FREE' end,i.accessible) order by i.seat)::text inventory
from shows s join inventory i on i.show_id=s.id left join orders o on i.owner_id=o.id
where s.id=? group by s.id
""",
            id);
    long deadline = (long) result.remove("deadline");
    if (online && result.get("version").equals(head.get("version"))) {
      try {
        cache.psetex(
            key,
            Math.max(1, deadline - (long) result.get("serverTime")),
            deadline + "|" + result.get("inventory"));
      } catch (redis.clients.jedis.exceptions.JedisException ex) {
        metrics.counter("vv.map.cache", "result", "fallback").increment();
      }
    }
    return result;
  }

  record Page(int number, int size) {
    static Page of(JsonNode j) {
      int p = j.path("page").asInt(), s = j.path("size").asInt();
      check(p >= 1 && p <= 10000 && s >= 1 && s <= 50, 400, "Invalid page");
      return new Page(p, s);
    }

    int offset() {
      return (number - 1) * size;
    }

    Object response(List<?> rows) {
      return Map.of(
          "items",
          rows.subList(0, Math.min(rows.size(), size)),
          "page",
          number,
          "size",
          size,
          "hasMore",
          rows.size() > size);
    }
  }

  @PostMapping("/v/browse")
  public Object browse(@RequestBody Command c) {
    var j = c.data();
    Page page = Page.of(j);
    String city = j.path("city").asText(),
        day = j.path("day").asText(),
        kind = j.path("kind").asText(),
        status = j.path("status").asText(),
        query = j.path("q").asText().toLowerCase(Locale.ROOT);
    check(
        Set.of("", "All", "Available", "Sold out", "Cancelled").contains(status),
        400,
        "Invalid availability");
    List<String> matches = new ArrayList<>();
    schedule
        .fields()
        .forEachRemaining(
            pair -> {
              if (pair.getValue().path("title").asText().toLowerCase(Locale.ROOT).contains(query))
                matches.add(pair.getKey());
            });
    if (j.path("matches").isArray()) {
      matches.clear();
      for (var id : j.get("matches")) if (schedule.has(id.asText())) matches.add(id.asText());
    }
    return page.response(
        db.queryForList(
            """
with summary as (
  select s.id,s.kind,s.starts,s.layout,s.cancelled,
  count(*) filter (where not s.cancelled and not i.blocked and
    (o.id is null or o.status!='CONFIRMED' and (o.status not in ('PENDING','HELD') or o.expires<=statement_timestamp()))) as free
  from shows s join inventory i on i.show_id=s.id left join orders o on i.owner_id=o.id
  where s.starts>statement_timestamp()
    and (?='' or s.kind=?) and (?='' or split_part(s.id,'~',2)=?)
    and (?='' or split_part(s.id,'~',4)=?)
    and (split_part(s.id,'~',1)=any(string_to_array(?,',')) or strpos(lower(s.id),?)>0)
  group by s.id
), labeled as (
  select *, case when cancelled then 'Cancelled' when free>0 then 'Available' else 'Sold out' end status from summary
)
select id,kind,layout,free,status from labeled where (? in ('','All') or status=?) order by starts,id limit ? offset ?
""",
            kind,
            kind,
            city,
            city,
            day,
            day,
            String.join(",", matches),
            query,
            status,
            status,
            page.size() + 1,
            page.offset()));
  }

  List<Map<String, Object>> lock(String show, String ids) {
    long start = System.nanoTime();
    var rows =
        db.queryForList(
            "select seat,owner_id,blocked,price from inventory where show_id=? and"
                + " seat=any(string_to_array(?,',')) order by seat for update",
            show,
            ids);
    metrics
        .timer("vv.inventory.lock")
        .record(System.nanoTime() - start, java.util.concurrent.TimeUnit.NANOSECONDS);
    return rows;
  }

  Map<String, Object> order(String id, Actor a) {
    return one("select * from orders where id=? and actor=? for update", id, a.id());
  }

  Map<String, Object> view(Map<String, Object> o) {
    String status = (String) o.get("status");
    long deadline = time(o, "expires"),
        clock = o.containsKey("asof") ? (long) o.get("asof") : now();
    if (status.equals("HELD") && deadline <= clock) status = "EXPIRED";
    var out = new LinkedHashMap<String, Object>();
    if (o.get("review") != null) out.put("review", o.get("review"));
    out.put("ticket", o.get("id"));
    out.put("status", status);
    out.put("hostedPayment", "stripe".equals(env("VV_PAYMENT", "simulator")));
    out.put("seats", o.get("seats").toString().split(","));
    out.put("amount", o.get("amount"));
    out.put("currency", "INR");
    out.put("layout", o.get("layout"));
    out.put("key", o.get("show_id").toString().replace('~', '/'));
    out.put("trace", o.get("trace"));
    out.put("expires", deadline);
    out.put("serverTime", clock);
    if (status.equals("CONFIRMED"))
      out.put(
          "codes",
          o.containsKey("codes")
              ? read(o.get("codes").toString())
              : db.queryForList(
                  "select seat,code,used_at is not null as used from tickets where order_id=? and"
                      + " not revoked order by seat",
                  o.get("id")));
    return out;
  }

  @PostMapping("/v/hold")
  public Object hold(@RequestBody Command cmd) {
    Actor a = cmd.actor();
    a.require("buyer");
    var j = cmd.data();
    fields(j, "show", "seats", "holdKey");
    String holdKey = j.has("holdKey") ? uuid(j, "holdKey") : null;
    String id = str(j, "show");
    var input = j.path("seats");
    check(
        input.isArray() && input.size() >= 1 && input.size() <= 8, 400, "Pick 1–8 distinct seats");
    var seats = new TreeSet<String>();
    for (JsonNode x : input)
      check(
          x.isTextual()
              && x.asText().matches("([12][0-9]{2}-)?[A-I][1-9][0-9]?")
              && seats.add(x.asText()),
          400,
          "Invalid or repeated seat");
    return atomic(
        () -> {
          db.queryForList("select pg_advisory_xact_lock(hashtextextended(?,0))", a.id());
          if (holdKey != null) {
            var prior =
                db.queryForList(
                    "select * from orders where actor=? and hold_key=?", a.id(), holdKey);
            if (!prior.isEmpty()) {
              var existing = prior.getFirst();
              check(
                  id.equals(existing.get("show_id"))
                      && String.join(",", seats).equals(existing.get("seats")),
                  409,
                  "Hold key already used for another selection");
              return view(existing);
            }
          }
          var show = show(id);
          var rows = lock(id, String.join(",", seats));
          check(rows.size() == seats.size(), 400, "Unknown seat");
          long clock = now();
          check(time(show, "starts") > clock, 409, "Show closed");
          int count =
              db.queryForObject(
                  "select coalesce(sum(cardinality(string_to_array(seats,','))),0) from orders"
                      + " where actor=? and expires>to_timestamp(?/1000.0) and status in"
                      + " ('HELD','PENDING')",
                  Integer.class,
                  a.id(),
                  clock);
          check(count + rows.size() <= 8, 429, "Eight held seats per buyer");
          int purchased =
              db.queryForObject(
                  "select coalesce(sum(cardinality(string_to_array(seats,','))),0) from orders"
                      + " where actor=? and show_id=? and (status='CONFIRMED' or (status in"
                      + " ('HELD','PENDING') and expires>clock_timestamp()))",
                  Integer.class,
                  a.id(),
                  id);
          check(purchased + rows.size() <= 8, 429, "Eight tickets per account for this show.");
          check(
              db.queryForObject(
                      "select count(*) from orders where actor=? and created>now()-interval '5"
                          + " minutes'",
                      Integer.class,
                      a.id())
                  < 12,
              429,
              "Too many holds. Try again in five minutes.");
          int total = 0;
          List<String> lost = new ArrayList<>();
          // Read owners after taking all locks, so a competing transaction's commit is visible.
          var occupied =
              new HashSet<>(
                  db.queryForList(
                      """
select i.seat from inventory i join orders o on i.owner_id=o.id
where i.show_id=? and i.seat=any(string_to_array(?,','))
  and (o.status='CONFIRMED' or o.status in ('HELD','PENDING') and o.expires>to_timestamp(?/1000.0))
""",
                      String.class,
                      id,
                      String.join(",", seats),
                      clock));
          for (var row : rows) {
            if ((boolean) row.get("blocked") || occupied.contains(row.get("seat")))
              lost.add(row.get("seat").toString());
            total += (int) row.get("price");
          }
          if (!lost.isEmpty()) {
            metrics.counter("vv.hold.conflict").increment();
            check(false, 409, "Unavailable seats: " + String.join(", ", lost));
          }
          String ref = uid();
          long until = Math.min(clock + 300000, time(show, "starts"));
          db.update(
              "insert into"
                  + " orders(id,show_id,actor,seats,amount,layout,expires,status,trace,hold_key)"
                  + " values(?,?,?,?,?,?,to_timestamp(?/1000.0),'HELD',?,?)",
              ref,
              id,
              a.id(),
              String.join(",", seats),
              total,
              show.get("layout"),
              until,
              a.trace(),
              holdKey);
          db.update(
              "update inventory set owner_id=? where show_id=? and"
                  + " seat=any(string_to_array(?,','))",
              ref,
              id,
              String.join(",", seats));
          change(id, a.trace(), "HELD", ref, of());
          return view(order(ref, a));
        });
  }

  void clear(String ref, String status) {
    db.update("update inventory set owner_id=null where owner_id=?", ref);
    db.update("update orders set status=? where id=?", status, ref);
  }

  @PostMapping("/v/release")
  public Object release(@RequestBody Command c) {
    c.actor().require("buyer");
    return atomic(
        () -> {
          String ref = uuid(c.data(), "id");
          var o = order(ref, c.actor());
          if (o.get("status").equals("HELD")) {
            clear(ref, "RELEASED");
            change(o.get("show_id").toString(), c.actor().trace(), "RELEASED", ref, of());
          }
          return of("released", true);
        });
  }

  @PostMapping("/v/checkout")
  public Object checkout(@RequestBody Command c) {
    var j = c.data();
    var a = c.actor();
    a.require("buyer");
    fields(j, "id", "amount", "currency", "retry", "mode");
    String ref = uuid(j, "id"), retry = uuid(j, "retry"), mode = str(j, "mode");
    check(
        "stripe".equals(env("VV_PAYMENT", "simulator"))
            ? mode.equals("stripe")
            : Set.of("success", "decline", "slow", "late").contains(mode),
        400,
        "Invalid payment mode");
    return atomic(
        () -> {
          var o = order(ref, a);
          String show = o.get("show_id").toString();
          check(
              j.path("amount").isInt()
                  && o.get("amount").equals(j.get("amount").intValue())
                  && "INR".equals(str(j, "currency")),
              409,
              "Quote changed");
          if (o.get("retry_key") != null) {
            check(
                retry.equals(o.get("retry_key")) && mode.equals(o.get("mode")),
                409,
                "Retry key or body changed");
            return view(o);
          }
          check(
              o.get("status").equals("HELD") && time(o, "expires") > now(),
              409,
              "Seat hold expired");
          try {
            db.update(
                "update orders set retry_key=?,mode=?,status='PENDING' where id=?",
                retry,
                mode,
                ref);
          } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(
                org.springframework.http.HttpStatus.CONFLICT, "Retry key reused");
          }
          change(
              show,
              a.trace(),
              "CHARGE",
              ref,
              of(
                  "amount",
                  o.get("amount"),
                  "currency",
                  "INR",
                  "actor",
                  a.id(),
                  "mode",
                  mode,
                  "expires",
                  time(o, "expires")));
          return view(order(ref, a));
        });
  }

  @PostMapping("/outcome")
  public Object outcome(@RequestBody Event e) {
    return atomic(
        () -> {
          if (db.update("insert into inbox(id) values(?) on conflict do nothing", e.id()) == 0)
            return of("duplicate", true);
          var o = one("select * from orders where id=? for update", e.ref());
          check(
              e.showId().equals(o.get("show_id"))
                  && o.get("actor").equals(str(e.payload(), "actor"))
                  && o.get("amount").equals(e.payload().path("amount").asInt())
                  && "INR".equals(str(e.payload(), "currency")),
              409,
              "Unmatched outcome");
          String status = o.get("status").toString(), ref = e.ref(), id = e.showId();
          if (e.kind().equals("REFUNDED") && status.equals("REFUND_PENDING")) {
            db.update("update orders set status='REFUNDED' where id=?", ref);
            change(id, e.trace(), "RETURNED", ref, of());
          } else if (e.kind().equals("DECLINED") && status.equals("PENDING")) {
            clear(ref, "DECLINED");
            change(id, e.trace(), "FAILED", ref, of());
          } else if (e.kind().equals("PAID")
              && Set.of("PENDING", "EXPIRED", "CANCELLED", "DECLINED").contains(status)) {
            var rows = lock(id, o.get("seats").toString());
            boolean valid =
                status.equals("PENDING")
                    && rows.stream().allMatch(r -> ref.equals(r.get("owner_id")))
                    && time(o, "expires") > now()
                    && !((boolean)
                        one("select cancelled from shows where id=?", id).get("cancelled"));
            if (valid) {
              db.batchUpdate(
                  "insert into tickets(code,order_id,show_id,seat) values(?,?,?,?)",
                  rows.stream().map(r -> new Object[] {uid(), ref, id, r.get("seat")}).toList());
              db.update("update orders set status='CONFIRMED' where id=?", ref);
              change(id, e.trace(), "ISSUED", ref, of());
            } else refund(o, e.trace());
          }
          return of("received", true);
        });
  }

  void refund(Map<String, Object> o, String trace) {
    String ref = o.get("id").toString();
    db.update("update tickets set revoked=true where order_id=?", ref);
    clear(ref, "REFUND_PENDING");
    change(o.get("show_id").toString(), trace, "REFUND", ref, of("amount", o.get("amount")));
  }

  @PostMapping("/v/detail")
  public Object detail(@RequestBody Command c) {
    c.actor().require("buyer");
    return atomic(() -> view(order(uuid(c.data(), "id"), c.actor())));
  }

  @PostMapping("/v/history")
  public Object history(@RequestBody Command c) {
    c.actor().require("buyer");
    Page page = Page.of(c.data());
    var rows =
        db.queryForList(
            """
with selected as (
  select * from orders where actor=? and retry_key is not null order by created desc,id limit ? offset ?
), passes as (
  select t.order_id,json_agg(json_build_object('seat',t.seat,'code',t.code,'used',t.used_at is not null)
    order by t.seat)::text codes from tickets t join selected s on s.id=t.order_id
    where not t.revoked group by t.order_id
)
select selected.*,coalesce(passes.codes,'[]') codes,
  floor(extract(epoch from statement_timestamp())*1000)::bigint asof
from selected left join passes on passes.order_id=selected.id order by created desc,id
""",
            c.actor().id(),
            page.size() + 1,
            page.offset());
    return page.response(rows.stream().map(this::view).toList());
  }

  @PostMapping({"/v/cancel", "/v/reissue"})
  public Object amend(@RequestBody Command c, jakarta.servlet.http.HttpServletRequest req) {
    c.actor().require("buyer");
    return atomic(
        () -> {
          String ref = uuid(c.data(), "id");
          var o = order(ref, c.actor());
          boolean cancel = req.getRequestURI().endsWith("cancel");
          if (cancel && Set.of("REFUNDED", "REFUND_PENDING").contains(o.get("status")))
            return view(o);
          check(o.get("status").equals("CONFIRMED"), 409, "Ticket inactive");
          var s = show(o.get("show_id").toString());
          check(
              !cancel || time(s, "starts") > now() + 1800000,
              409,
              "Cancellation closes 30 minutes before showtime");
          var codes =
              db.queryForList(
                  "select * from tickets where order_id=? and not revoked order by seat for update",
                  ref);
          check(codes.stream().noneMatch(t -> t.get("used_at") != null), 409, "Already admitted");
          if (cancel
              && (int) o.get("amount")
                  >= Integer.parseInt(env("VV_REFUND_REVIEW_PAISE", "500000"))) {
            check(
                !"DECLINED".equals(o.get("review")),
                409,
                "Request declined. Contact venue support.");
            db.update("update orders set review='PENDING' where id=? and review is null", ref);
            audit(c.actor(), "REFUND_REQUEST", ref, "Pending review");
          } else if (cancel) refund(o, c.actor().trace());
          else
            db.update(
                "update tickets set code=gen_random_uuid()::text where order_id=? and not revoked",
                ref);
          return view(order(ref, c.actor()));
        });
  }

  @PostMapping("/v/refunds")
  public Object reviews(@RequestBody Command c) {
    Actor a = c.actor();
    a.require("operator");
    var j = c.data();
    fields(j, "id", "decision");
    return atomic(
        () -> {
          if (!j.isEmpty()) {
            String ref = uuid(j, "id"), decision = str(j, "decision");
            check(Set.of("APPROVED", "DECLINED").contains(decision), 400, "Invalid decision");
            var o =
                one(
                    "select * from orders where id=? and review='PENDING' and status='CONFIRMED'"
                        + " for update",
                    ref);
            check(
                !a.id().equals(o.get("actor")), 403, "Another operator must review this request.");
            if (decision.equals("APPROVED")) {
              var show = show((String) o.get("show_id"));
              check(time(show, "starts") > now() + 1800000, 409, "Approval window closed.");
              var tickets =
                  db.queryForList(
                      "select used_at from tickets where order_id=? and not revoked order by seat"
                          + " for update",
                      ref);
              check(
                  !tickets.isEmpty() && tickets.stream().allMatch(x -> x.get("used_at") == null),
                  409,
                  "Ticket already used or revoked.");
              refund(o, a.trace());
            }
            db.update("update orders set review=? where id=?", decision, ref);
            audit(a, "REFUND_" + decision, ref, "Staff decision");
          }
          return of(
              "items",
              db.queryForList(
                  "select id,show_id,amount,seats from orders where review='PENDING' and"
                      + " status='CONFIRMED' order by created limit 50"));
        });
  }

  @PostMapping("/v/scan")
  public Object scan(@RequestBody Command c) {
    c.actor().require("scanner");
    fields(c.data(), "show", "code");
    String id = str(c.data(), "show");
    check(id.equals(c.actor().assignment()), 403, "Wrong event");
    return atomic(
        () -> {
          String code = str(c.data(), "code");
          var rows =
              db.queryForList(
                  "update tickets set used_at=clock_timestamp() where show_id=? and code=? and not"
                      + " revoked and used_at is null and exists(select 1 from shows where id=? and"
                      + " not cancelled) returning seat",
                  id,
                  code,
                  id);
          if (rows.isEmpty()) {
            boolean used =
                !db.queryForList(
                        "select 1 from tickets where show_id=? and code=? and not revoked and"
                            + " used_at is not null",
                        id,
                        code)
                    .isEmpty();
            check(false, 409, used ? "Already used" : "Invalid ticket");
          }
          audit(c.actor(), "ADMITTED", id, rows.getFirst().get("seat").toString());
          return of("admitted", rows.getFirst().get("seat"));
        });
  }

  void audit(Actor a, String op, String id, String detail) {
    db.update(
        "insert into audit(actor,operation,show_id,detail,trace) values(?,?,?,?,?)",
        a.id(),
        op,
        id,
        detail,
        a.trace());
  }

  @PostMapping("/v/admin")
  public Object admin(@RequestBody Command c) {
    var a = c.actor();
    a.require("operator");
    var j = c.data();
    String id = str(j, "show"), op = str(j, "action");
    return atomic(
        () -> {
          if (op.equals("report"))
            return one(
                """
select count(*) filter(where status='CONFIRMED') paid,
 coalesce(sum(amount) filter(where status='CONFIRMED'),0) revenue,
 count(*) filter(where status='REFUNDED') refunds,
 count(*) filter(where status='REFUND_PENDING') pending_refunds,
 (select count(*) from tickets where show_id=? and used_at is not null) admissions,
 (select count(*) from inventory i left join orders o on i.owner_id=o.id where i.show_id=? and not i.blocked and
  (o.id is null or o.status!='CONFIRMED' and o.expires<=now())) remaining,
 (select count(*) from inventory i join orders o on i.owner_id=o.id where i.show_id=? and o.status in ('PENDING','HELD') and o.expires>now()) held
from orders where show_id=?
""",
                id,
                id,
                id,
                id);
          if (op.equals("cancelShow")) {
            check("REFUND_ALL".equals(str(j, "plan")), 400, "Refund plan required");
            one("select * from shows where id=? for update", id);
            db.update("update shows set cancelled=true where id=?", id);
            // Lock in a stable order and enqueue each refund in the same transaction as
            // cancellation.
            db.update(
                """
with locked as materialized (
  select id from orders where show_id=? and status in ('PENDING','CONFIRMED','HELD')
  order by id for update
), changed as (
  update orders o set status=case when o.status='CONFIRMED' then 'REFUND_PENDING' else 'CANCELLED' end
  from locked l where o.id=l.id returning o.*
)
insert into outbox(id,show_id,version,kind,ref,trace,payload)
select gen_random_uuid()::text,s.id,s.version+1,'REFUND',o.id,?,json_build_object('amount',o.amount)::text
from changed o join shows s on s.id=o.show_id where o.status='REFUND_PENDING'
""",
                id,
                a.trace());
            db.update("update tickets set revoked=true where show_id=? and not revoked", id);
            db.update("update inventory set blocked=true,owner_id=null where show_id=?", id);
            audit(a, op, id, "REFUND_ALL");
          } else {
            check(Set.of("block", "unblock").contains(op), 400, "Unknown action");
            show(id);
            String seat = str(j, "seat");
            check(
                db.update(
                        "update inventory set blocked=? where show_id=? and seat=? and owner_id is"
                            + " null",
                        op.equals("block"),
                        id,
                        seat)
                    == 1,
                409,
                "Seat occupied or unknown");
            audit(a, op, id, seat);
          }
          change(id, a.trace(), "ADMIN", null, of());
          return of("ok", true);
        });
  }

  @Scheduled(fixedDelay = 1500)
  void expire() {
    atomic(
        () -> {
          // One version per changed show. The owner predicate preserves seats reclaimed after
          // expiry.
          db.update(
              """
with due as materialized (
  select id from orders where status in ('HELD','PENDING') and expires<=now()
  order by expires,id limit 30 for update skip locked
), expired as (
  update orders o set status='EXPIRED' from due d where o.id=d.id returning o.id,o.show_id,o.trace
), cleared as (
  update inventory i set owner_id=null from expired e where i.owner_id=e.id
), versions as (
  update shows s set version=version+1 where s.id in (select show_id from expired)
  returning s.id,s.version
)
insert into outbox(id,show_id,version,kind,ref,trace,payload)
select gen_random_uuid()::text,v.id,v.version,'EXPIRED',e.id,e.trace,'{}'
from expired e join versions v on v.id=e.show_id
""");
          return true;
        });
  }
}
