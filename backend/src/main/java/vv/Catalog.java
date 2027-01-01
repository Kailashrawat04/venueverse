package vv;

import static java.util.Map.of;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.*;

@RestController
@ConditionalOnProperty(name = "unit", havingValue = "catalog")
class Catalog extends Core {
  final JsonNode data;

  final Discovery discovery;

  Catalog(Discovery discovery) throws Exception {
    this.discovery = discovery;
    try (var in = getClass().getResourceAsStream("/venues.json")) {
      data = new com.fasterxml.jackson.databind.ObjectMapper().readTree(in);
    }
  }

  @PostMapping("/v/discover")
  public Object discover(@RequestBody Command cmd) {
    return discovery.find(cmd.data().path("q").asText());
  }

  @PostMapping("/v/prepare")
  public Object prepare(@RequestBody Command cmd) {
    var d = cmd.data();
    String id = str(d, "show");
    var parts = id.split("~", -1);
    check(
        parts.length == 5 && parts[2].matches("[0-3]") && parts[4].matches("[0-9]{2}:[0-9]{2}"),
        400,
        "Invalid show");
    var event = discovery.event(parts[0]);
    String kind = event.path("kind").asText();
    check(
        !kind.isEmpty()
            && data.get("cities").toString().contains("\"" + parts[1] + "\"")
            && parts[1].matches("[a-zA-Z]+"),
        400,
        "Unknown title or city");
    var times = event.path("times").path(Integer.parseInt(parts[2]));
    check(times.isArray(), 400, "Invalid hall");
    Instant start;
    try {
      start = OffsetDateTime.parse(parts[3] + "T" + parts[4] + ":00+05:30").toInstant();
    } catch (Exception ex) {
      throw new IllegalArgumentException();
    }
    boolean custom = d.has("prices");
    if (custom) {
      cmd.actor().require("operator");
      fields(d, "show", "prices");
      check(d.path("prices").isObject() && d.path("prices").size() <= 10, 400, "Invalid bands");
      Set<String> bands = new HashSet<>();
      data.path("layouts").path(kind).forEach(s -> bands.add(s.get("band").asText()));
      d.path("prices")
          .fields()
          .forEachRemaining(
              x ->
                  check(
                      bands.contains(x.getKey())
                          && x.getValue().isInt()
                          && x.getValue().asInt() > 0
                          && x.getValue().asInt() <= 10000000,
                      400,
                      "Invalid price in paise"));
    }
    var known = db.queryForList("select * from shows where id=?", id);
    if (!known.isEmpty() && !custom && (boolean) known.getFirst().get("ready"))
      return of("ready", true);
    check(
        start.isAfter(Instant.now()) && start.isBefore(Instant.now().plus(Duration.ofDays(8))),
        409,
        "Show outside booking window");
    check(
        custom || !known.isEmpty() || times.toString().contains("\"" + parts[4] + "\""),
        404,
        "No such show");
    if (custom) check(known.isEmpty(), 409, "Snapshot frozen. Create another show time.");
    int added =
        db.update(
            "insert into shows(id,kind,layout,starts,prices) values(?,?,?,to_timestamp(?),?) on"
                + " conflict do nothing",
            id,
            kind,
            custom ? 2 : 1,
            start.getEpochSecond(),
            custom ? encode(d.get("prices")) : "{}");
    if (custom) {
      check(added == 1, 409, "Already created");
      db.update(
          "insert into audit(actor,show_id,trace) values(?,?,?)",
          cmd.actor().id(),
          id,
          cmd.actor().trace());
    }
    var row = one("select * from shows where id=?", id);
    post(
        "booking",
        "/snapshot",
        of(
            "show",
            id,
            "kind",
            kind,
            "start",
            start.getEpochSecond(),
            "prices",
            read(row.get("prices").toString()),
            "layout",
            row.get("layout")));
    db.update("update shows set ready=true where id=?", id);
    return of("ready", true);
  }
}
