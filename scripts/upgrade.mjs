import { rollout } from "./rollout.mjs";
import { docker, probe } from "./local-compose.mjs";
const tags = await rollout({ docker, probe });
console.log("Upgrade verified. Previous local image tags", tags.join(", "));
