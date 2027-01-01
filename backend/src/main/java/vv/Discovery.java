package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mongodb.*;
import com.mongodb.client.*;
import com.mongodb.client.model.*;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.bson.Document;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "unit", havingValue = "catalog")
final class Discovery {
  private final ObjectMapper json;
  private final MongoClient mongo;
  private final String search;
  private final String basic;
  private final JsonNode builtIn;
  private volatile JsonNode documents;
  private volatile boolean current;
  private volatile boolean indexed;
  private String lastIndex = "";

  Discovery(ObjectMapper json) throws Exception {
    this.json = json;
    try (var in = getClass().getResourceAsStream("/venues.json")) {
      builtIn = json.readTree(in).get("schedule");
    }
    documents = builtIn;
    if (!"true".equals(System.getenv("VV_DATA_STACK"))) {
      mongo = null;
      search = null;
      basic = null;
      return;
    }
    String host = Core.env("MONGO_HOST", "mongo:27017");
    var settings =
        MongoClientSettings.builder()
            .applyConnectionString(
                new ConnectionString(
                    "mongodb://" + host + "/venueverse?directConnection=true&retryWrites=false"))
            .credential(
                MongoCredential.createCredential(
                    "vv_catalog", "venueverse", required("MONGO_PASSWORD").toCharArray()))
            .applyToClusterSettings(c -> c.serverSelectionTimeout(1600, TimeUnit.MILLISECONDS))
            .applyToConnectionPoolSettings(p -> p.maxSize(5))
            .applyToSocketSettings(
                s ->
                    s.connectTimeout(1400, TimeUnit.MILLISECONDS)
                        .readTimeout(2500, TimeUnit.MILLISECONDS))
            .build();
    mongo = MongoClients.create(settings);
    search = Core.env("SEARCH_URL", "http://search:9200") + "/vv_events_v1/";
    basic =
        "Basic "
            + Base64.getEncoder()
                .encodeToString(
                    ("vv_catalog:" + required("SEARCH_PASSWORD")).getBytes(StandardCharsets.UTF_8));
    refresh();
  }

  private static String required(String key) {
    String value = System.getenv(key);
    if (value == null || value.length() < 20)
      throw new IllegalStateException("Missing catalogue credentials");
    return value;
  }

  @PreDestroy
  void close() {
    if (mongo != null) mongo.close();
  }

  JsonNode event(String id) {
    return documents.path(id);
  }

  // One bulk seed and one collection read per refresh. User-edited fields survive restart.
  @Scheduled(initialDelay = 30000, fixedDelay = 30000)
  void refresh() {
    if (mongo == null) return;
    try {
      var collection = mongo.getDatabase("venueverse").getCollection("events");
      if (!current) {
        List<WriteModel<Document>> seed = new ArrayList<>();
        builtIn
            .fields()
            .forEachRemaining(
                e ->
                    seed.add(
                        new UpdateOneModel<>(
                            Filters.eq("_id", e.getKey()),
                            new Document("$setOnInsert", Document.parse(e.getValue().toString())),
                            new UpdateOptions().upsert(true))));
        collection.bulkWrite(seed, new BulkWriteOptions().ordered(false));
      }
      ObjectNode next = json.createObjectNode();
      List<String> ids = new ArrayList<>();
      builtIn.fieldNames().forEachRemaining(ids::add);
      for (var doc : collection.find(Filters.in("_id", ids)).limit(ids.size())) {
        var item = json.readTree(doc.toJson());
        String id = item.path("_id").asText();
        String title = item.path("title").asText("").strip();
        var original = builtIn.get(id);
        if (original == null
            || !item.path("kind").equals(original.get("kind"))
            || title.isEmpty()
            || title.length() > 120
            || !item.path("times").isArray()
            || item.path("times").size() != original.path("times").size())
          throw new IllegalStateException();
        for (var times : item.path("times")) {
          if (!times.isArray() || times.size() > 50) throw new IllegalStateException();
          for (var time : times) java.time.LocalTime.parse(time.asText());
        }
        next.set(id, item);
      }
      if (next.size() != ids.size()) throw new IllegalStateException();
      documents = next;
      current = true;
    } catch (Exception unavailable) {
      current = false;
      return; // retain last valid snapshot
    }
    try {
      StringBuilder bulk = new StringBuilder();
      for (var it = documents.fields(); it.hasNext(); ) {
        var pair = it.next();
        var item = pair.getValue();
        bulk.append(json.writeValueAsString(of("index", of("_id", pair.getKey()))))
            .append('\n')
            .append(
                json.writeValueAsString(
                    of(
                        "title",
                        item.path("title").asText(),
                        "kind",
                        item.path("kind").asText(),
                        "info",
                        item.path("info"),
                        "aliases",
                        item.path("aliases").isArray() ? item.get("aliases") : List.of())))
            .append('\n');
      }
      if (!indexed || !lastIndex.contentEquals(bulk)) {
        var result = elastic("_bulk?refresh=wait_for", bulk.toString(), true);
        if (result.path("errors").asBoolean(true)) throw new IllegalStateException();
        // Warm the query path before advertising fuzzy search to the browser.
        lookup("orbit", 1);
        lastIndex = bulk.toString();
        indexed = true;
      }
    } catch (Exception ex) {
      indexed = false;
    }
  }

  private JsonNode elastic(String path, String body, boolean indexing) throws Exception {
    var request =
        HttpRequest.newBuilder(URI.create(search + path))
            .header("Authorization", basic)
            .header("Content-Type", indexing ? "application/x-ndjson" : "application/json")
            .timeout(Duration.ofMillis(indexing ? 5500 : 2500))
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build();
    var result = Core.client.send(request, HttpResponse.BodyHandlers.ofString());
    if (result.statusCode() != 200) throw new IllegalStateException();
    return json.readTree(result.body());
  }

  private JsonNode lookup(String q, int size) throws Exception {
    var query =
        of(
            "size",
            size,
            "_source",
            false,
            "query",
            of(
                "multi_match",
                of(
                    "fields",
                    List.of("title^4", "aliases^3", "info"),
                    "query",
                    q,
                    "operator",
                    "and",
                    "fuzziness",
                    "AUTO",
                    "max_expansions",
                    20)));
    var hits = elastic("_search", json.writeValueAsString(query), false);
    if (hits.path("timed_out").asBoolean() || hits.path("_shards").path("failed").asInt() != 0)
      throw new IllegalStateException();
    return hits;
  }

  Object find(String q) {
    JsonNode snapshot = documents;
    Map<String, String> titles = new LinkedHashMap<>();
    Set<String> ids = new LinkedHashSet<>();
    snapshot
        .fields()
        .forEachRemaining(
            entry -> {
              String title = entry.getValue().path("title").asText();
              titles.put(entry.getKey(), title);
              if (title.toLowerCase(Locale.ROOT).contains(q.toLowerCase(Locale.ROOT)))
                ids.add(entry.getKey());
            });
    boolean fuzzy = false;
    if (!q.isBlank() && indexed) {
      try {
        var hits = lookup(q, titles.size());
        for (var hit : hits.path("hits").path("hits")) {
          String id = hit.path("_id").asText();
          if (titles.containsKey(id)) ids.add(id);
        }
        fuzzy = true;
      } catch (Exception unavailable) {
        // Retry the next query immediately after a timeout. A lost index needs rebuilding.
        if (!(unavailable instanceof java.net.http.HttpTimeoutException)) indexed = false;
      }
    }
    return of(
        "ids",
        ids,
        "titles",
        titles,
        "catalogue",
        current ? "mongodb" : "snapshot",
        "search",
        fuzzy ? "elasticsearch" : "literal");
  }
}
