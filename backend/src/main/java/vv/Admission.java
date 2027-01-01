package vv;

import static vv.Core.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.*;

final class Admission {
  final Gateway g;
  final int limit = Integer.parseInt(env("VV_QUEUE_CAPACITY", "120"));

  Admission(Gateway gate) {
    g = gate;
    if (limit < 1) throw new IllegalArgumentException("Queue capacity must be positive");
  }

  // Each active buyer occupies a turn for 15 s. Unattended queue entries expire.
  long position(String show, String actor, boolean leave) {
    String root = "vv:queue:{" + Accounts.fingerprint(show) + "}";
    return (long)
        g.redis.eval(
            """
local q,seen,active,seq=unpack(KEYS)
local who,limit=ARGV[1],tonumber(ARGV[2])
local now=tonumber(redis.call('TIME')[1])
for _,old in ipairs(redis.call('ZRANGEBYSCORE',seen,'-inf',now,'LIMIT',0,500)) do
  redis.call('ZREM',q,old)
  redis.call('ZREM',seen,old)
end
redis.call('ZREMRANGEBYSCORE',active,'-inf',now)
if ARGV[3]=='true' then
  redis.call('ZREM',q,who)
  redis.call('ZREM',seen,who)
  redis.call('ZREM',active,who)
  return 0
end
if redis.call('ZSCORE',active,who) then return 0 end
if not redis.call('ZSCORE',q,who) then redis.call('ZADD',q,redis.call('INCR',seq),who) end
redis.call('ZADD',seen,now+20,who)
local rank=redis.call('ZRANK',q,who)
if rank<limit-redis.call('ZCARD',active) then
  redis.call('ZREM',q,who)
  redis.call('ZREM',seen,who)
  redis.call('ZADD',active,now+15,who)
  rank=-1
end
for _,k in ipairs(KEYS) do redis.call('EXPIRE',k,60) end
return rank+1
""",
            List.of(root + ":line", root + ":seen", root + ":active", root + ":seq"),
            List.of(actor, "" + limit, "" + leave));
  }

  // A gate sees a short-lived random reference. The original ticket never leaves the gateway.
  void rotate(JsonNode response) {
    for (var item : response.path("items")) rotate(item);
    for (var code : response.path("codes")) {
      String real = str(code, "code");
      String visible =
          (String)
              g.redis.eval(
                  """
                  local prior=redis.call('GET',KEYS[1])
                  if prior and redis.call('TTL',KEYS[1])>20 then return prior end
                  redis.call('SET',KEYS[1],ARGV[1],'EX',45)
                  redis.call('SET','vv:scan:'..ARGV[1],ARGV[2],'EX',45)
                  return ARGV[1]
                  """,
                  List.of("vv:active:" + real),
                  List.of(uid(), real));
      ((ObjectNode) code).put("code", visible);
    }
  }

  void resolve(ObjectNode j) {
    String real = g.redis.get("vv:scan:" + str(j, "code"));
    check(real != null, 409, "Code expired. Refresh the ticket.");
    j.put("code", real);
  }
}
