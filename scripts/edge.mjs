// Dry run by default. Append one hostname-scoped rule without replacing other zone rules.
const { VV_ORIGIN, CF_ZONE_ID, CF_API_TOKEN } = process.env;
const origin = new URL(VV_ORIGIN || "https://tickets.example.invalid");
if (
  origin.protocol !== "https:" ||
  origin.port ||
  !/^[a-zA-Z0-9.-]+$/.test(origin.hostname)
)
  throw Error("Configure an HTTPS origin.");
const host = origin.hostname;
const phase = "http_request_firewall_custom";
const rule = {
  ref: "venueverse_" + host.replaceAll(".", "_").replaceAll("-", "_"),
  description: "VenueVerse private routes and method policy on " + host,
  expression:
    '(http.host eq "' +
    host +
    '" and (starts_with(http.request.uri.path, "/actuator") or starts_with(http.request.uri.path, "/.env") or starts_with(http.request.uri.path, "/.git") or not (http.request.method in {"GET" "POST" "HEAD" "DELETE" "OPTIONS"})))',
  action: "block",
  enabled: true,
};
if (!process.argv.includes("--apply")) {
  console.log(JSON.stringify(rule, null, 2));
  process.exit(0);
}
if (
  !VV_ORIGIN ||
  host.endsWith(".invalid") ||
  !CF_API_TOKEN ||
  !CF_ZONE_ID?.match(/^[a-f0-9]{32}$/)
)
  throw Error("Provide a domain, zone and restricted API token.");
async function call(path, body) {
  const r = await fetch(
    "https://api.cloudflare.com/client/v4/zones/" +
      CF_ZONE_ID +
      "/rulesets" +
      path,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + CF_API_TOKEN,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (r.status === 404 && !body) return null;
  const data = await r.json();
  if (!r.ok || !data.success)
    throw Error(
      "Rules API returned " + r.status + ". Review zone permissions and plan.",
    );
  return data.result;
}
const previous = await call("/phases/" + phase + "/entrypoint");
const existing = previous?.rules?.find((item) => item.ref === rule.ref);
if (existing) {
  if (
    existing.action !== rule.action ||
    existing.expression !== rule.expression ||
    !existing.enabled
  )
    throw Error(
      "Managed rule changed. Review it in the zone before continuing.",
    );
  console.log("Rule already active.");
} else {
  if (previous) await call("/" + previous.id + "/rules", rule);
  else
    await call("", {
      name: "VenueVerse zone rules",
      kind: "zone",
      phase,
      rules: [rule],
    });
  console.log("Rule added for " + host);
}
