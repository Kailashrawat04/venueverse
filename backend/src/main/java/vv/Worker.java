package vv;

import static java.util.Map.of;

import java.net.URI;
import java.util.*;
import org.apache.kafka.clients.producer.*;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import redis.clients.jedis.JedisPooled;

@Component
@ConditionalOnProperty(name = "unit", havingValue = "worker")
class Worker extends Core {
  final JedisPooled redis = new JedisPooled(URI.create(env("REDIS_URL", "redis://redis:6379")));
  final String kafka = env("KAFKA", "");
  KafkaProducer<String, String> producer;

  void send(String source, Event e) throws Exception {

    switch (e.kind()) {
      case "CHARGE", "REFUND" -> post("payment", "/intent", e);
      case "PAID", "DECLINED", "REFUNDED" -> post("booking", "/outcome", e);
    }
    if (source.equals("booking")) {
      redis.eval(
          "local old=tonumber(redis.call('GET',KEYS[1]) or '0'); if tonumber(ARGV[1])>old then"
              + " redis.call('SETEX',KEYS[1],86400,ARGV[1]); end; return 1",
          List.of("live:" + e.showId()),
          List.of("" + e.version()));
      if (!kafka.isEmpty()) {
        if (producer == null)
          producer =
              new KafkaProducer<>(
                  of("bootstrap.servers", kafka, "enable.idempotence", true, "max.block.ms", 2000),
                  new StringSerializer(),
                  new StringSerializer());
        producer
            .send(
                new ProducerRecord<>(
                    "vv.inventory",
                    e.showId(),
                    encode(
                        of(
                            "id",
                            e.id(),
                            "show",
                            e.showId(),
                            "version",
                            e.version(),
                            "kind",
                            e.kind(),
                            "trace",
                            e.trace()))))
            .get(3, java.util.concurrent.TimeUnit.SECONDS);
      }
    }
    tx.execute(
        t -> {
          if (Set.of("ISSUED", "RETURNED", "FAILED").contains(e.kind()))
            db.update(
                "insert into notifications(id,ref,kind,trace) values(?,?,?,?) on conflict do"
                    + " nothing",
                e.id(),
                e.ref(),
                e.kind(),
                e.trace());
          db.update(
              "insert into deliveries(id,kind,trace) values(?,?,?) on conflict do nothing",
              e.id(),
              e.kind(),
              e.trace());
          return true;
        });
  }

  @Scheduled(fixedDelay = 300)
  void relay() {
    for (String source : List.of("booking", "payment"))
      try {
        var batch = post(source, "/pull", of());
        List<Event> events = new ArrayList<>();
        batch.forEach(j -> events.add(json.convertValue(j, Event.class)));
        events.sort(Comparator.comparingLong(Event::version));
        if (events.isEmpty()) continue;
        var ids = events.stream().map(Event::id).collect(java.util.stream.Collectors.joining(","));
        var delivered =
            new HashSet<>(
                db.queryForList(
                    "select id from deliveries where id=any(string_to_array(?,','))",
                    String.class,
                    ids));
        var results = new ArrayList<Map<String, Object>>();
        for (Event event : events) {
          boolean ok = false;
          try {
            if (!delivered.contains(event.id())) send(source, event);
            ok = true;
          } catch (Exception ex) {
            org.slf4j.LoggerFactory.getLogger(Worker.class)
                .atWarn()
                .addKeyValue("request_id", event.trace())
                .addKeyValue("type", ex.getClass().getSimpleName())
                .log("delivery.retry");
          }
          results.add(of("id", event.id(), "ok", ok));
        }
        post(source, "/ack-batch", results);
      } catch (Exception unavailable) {
        metrics.counter("vv.relay.unavailable", "source", source).increment();
      }
  }

  @Scheduled(fixedDelay = 2000)
  void offlineMailbox() {
    db.update("update notifications set sent_at=now() where sent_at is null");
  }
}
