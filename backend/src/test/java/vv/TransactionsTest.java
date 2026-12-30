package vv;

import static java.util.Map.of;
import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;

class TransactionsTest {
  static PostgreSQLContainer<?> pg;
  static DriverManagerDataSource root;
  static String url, usr, pw, schema;
  final ObjectMapper json = new ObjectMapper();

  @BeforeAll
  static void launch() {
    schema = "vv_test_" + UUID.randomUUID().toString().replace("-", "");
    url = System.getenv("VV_TEST_JDBC");
    if (url == null) {
      pg =
          new PostgreSQLContainer<>(
              "postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325");
      pg.start();
      url = pg.getJdbcUrl();
      usr = pg.getUsername();
      pw = pg.getPassword();
    } else {
      assertTrue(url.startsWith("jdbc:postgresql://127.0.0.1:"));
      usr = System.getenv("VV_TEST_USER");
      pw = System.getenv("VV_TEST_PASSWORD");
    }
    root = new DriverManagerDataSource(url, usr, pw);
  }

  @AfterAll
  static void stop() {
    if (pg != null) pg.stop();
  }

  <T extends Core> T setup(T s, String unit) {
    String name = schema + unit;
    new JdbcTemplate(root).execute("create schema " + name);
    var ds = new DriverManagerDataSource(url + "?currentSchema=" + name, usr, pw);
    new ResourceDatabasePopulator(new ClassPathResource("migrations/" + unit + ".sql")).execute(ds);
    s.json = json;
    s.db = new JdbcTemplate(ds);
    s.tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
    s.metrics = new SimpleMeterRegistry();
    return s;
  }

  @AfterEach
  void clean() {
    for (var s : List.of("booking", "payment"))
      new JdbcTemplate(root).execute("drop schema if exists " + schema + s + " cascade");
  }

  @Test
  void batchExpiryAndShowCancellation() throws Exception {
    Booking b = setup(new Booking(), "booking");
    b.snapshot(
        json.valueToTree(
            of(
                "show",
                "screen",
                "kind",
                "cinema",
                "layout",
                1,
                "prices",
                of(),
                "start",
                Instant.now().getEpochSecond() + 10000)));
    var buyer = new Actor(Core.uid(), "buyer", Core.uid(), null);
    for (int i = 1; i <= 5; i++)
      b.hold(new Command(buyer, json.valueToTree(of("show", "screen", "seats", List.of("A" + i)))));
    b.db.update("update orders set expires=now()-interval '1 second' where seats in ('A1','A2')");
    b.hold(new Command(buyer, json.valueToTree(of("show", "screen", "seats", List.of("A1")))));
    b.expire();
    b.expire();
    assertEquals(
        2, b.db.queryForObject("select count(*) from outbox where kind='EXPIRED'", Integer.class));
    assertEquals(
        4,
        b.db.queryForObject(
            "select count(*) from inventory where owner_id is not null", Integer.class));
    b.db.update("update orders set status='CONFIRMED' where seats in ('A3','A4')");
    b.db.update(
        "insert into tickets(code,order_id,show_id,seat) select"
            + " gen_random_uuid()::text,id,show_id,seats from orders where status='CONFIRMED'");
    var op =
        new Command(
            new Actor("local", "operator", Core.uid(), null),
            json.valueToTree(of("show", "screen", "action", "cancelShow", "plan", "REFUND_ALL")));
    b.admin(op);
    b.admin(op);
    assertEquals(
        2, b.db.queryForObject("select count(*) from outbox where kind='REFUND'", Integer.class));
    assertEquals(
        2,
        b.db.queryForObject(
            "select count(*) from orders where status='REFUND_PENDING'", Integer.class));
    assertEquals(
        2,
        b.db.queryForObject("select count(*) from orders where status='CANCELLED'", Integer.class));
    assertEquals(
        0,
        b.db.queryForObject(
            "select count(*) from inventory where owner_id is not null or not blocked",
            Integer.class));
    assertEquals(
        0, b.db.queryForObject("select count(*) from tickets where not revoked", Integer.class));
  }

  @Test
  void oneSeatTwentyBuyers() throws Exception {
    Booking booking = setup(new Booking(), "booking");
    booking.snapshot(
        json.valueToTree(
            of(
                "show",
                "screen",
                "kind",
                "cinema",
                "layout",
                1,
                "prices",
                of(),
                "start",
                Instant.now().getEpochSecond() + 10000)));
    int count = 20;
    var launch = new CyclicBarrier(count);
    try (var executor = Executors.newFixedThreadPool(count)) {
      var futures = new ArrayList<Future<Integer>>();
      for (int i = 0; i < count; i++)
        futures.add(
            executor.submit(
                () -> {
                  var c =
                      new Command(
                          new Actor(Core.uid(), "buyer", Core.uid(), null),
                          json.valueToTree(of("show", "screen", "seats", List.of("A7"))));
                  launch.await(15, TimeUnit.SECONDS);
                  try {
                    booking.hold(c);
                    return 200;
                  } catch (ResponseStatusException ex) {
                    return ex.getStatusCode().value();
                  }
                }));
      int won = 0, conflicts = 0;
      for (var f : futures) {
        int status = f.get(30, TimeUnit.SECONDS);
        if (status == 200) won++;
        else if (status == 409) conflicts++;
      }
      assertEquals(1, won);
      assertEquals(19, conflicts);
    }
    assertEquals(
        1,
        booking.db.queryForObject(
            "select count(*) from orders where status='HELD'", Integer.class));
    assertEquals(
        1,
        booking.db.queryForObject("select count(*) from outbox where kind='HELD'", Integer.class));
  }

  @Test
  void verifiedReceiptReplay() {
    Payment payment = setup(new Payment(), "payment");
    String ref = Core.uid(), actor = Core.uid(), trace = Core.uid();
    var payload =
        json.valueToTree(of("actor", actor, "amount", 25000, "currency", "INR", "mode", "success"));
    Event e = new Event(Core.uid(), "screen", 2, "CHARGE", ref, trace, payload);
    payment.intent(e);
    payment.intent(e);
    String raw = payment.fixture(payment.one("select * from attempts"));
    String signature = Payment.signature(raw, payment.secret);
    assertThrows(ResponseStatusException.class, () -> payment.callback(raw + " ", signature));
    for (int i = 0; i < 20; i++) payment.callback(raw, signature);
    String outOfOrder = raw.replace("succeeded", "payment_failed").replace("evt_", "evt_second_");
    payment.callback(outOfOrder, Payment.signature(outOfOrder, payment.secret));
    assertEquals("PAID", payment.one("select status from attempts").get("status"));
    assertEquals(1, payment.db.queryForObject("select count(*) from outbox", Integer.class));
    var refund = new Event(Core.uid(), "screen", 3, "REFUND", ref, trace, payload);
    payment.intent(refund);
    payment.intent(refund);
    assertEquals(1, payment.db.queryForObject("select count(*) from refunds", Integer.class));
  }
}
