// Update only the local default stack. Database files and volumes remain untouched.
export const units = ["booking", "payment", "catalog", "worker", "gateway"];

export async function rollout({ docker, probe, stamp = Date.now() }) {
  const compose = (...args) => docker("compose", "-f", "compose.yaml", ...args);
  if (
    docker(
      "ps",
      "-q",
      "--filter",
      "label=com.docker.compose.project=venueverse",
      "--filter",
      "label=com.docker.compose.service=booking2",
    ).trim()
  )
    throw Error("Stop the scale stack before upgrading.");
  const previous = units.map((unit) => {
    const container = compose("ps", "-q", unit).trim();
    if (!/^[a-f0-9]{12,64}$/.test(container))
      throw Error("Start the default stack first. Missing " + unit);
    const [id, image] = docker(
      "inspect",
      "--format",
      "{{.Image}} {{.Config.Image}}",
      container,
    )
      .trim()
      .split(" ");
    if (!/^sha256:[0-9a-f]{64}$/.test(id) || !image || image.includes("@"))
      throw Error("Cannot pin local image for " + unit);
    return { id, image, tag: "venueverse-rollback-" + unit + ":" + stamp };
  });
  await probe();
  compose("exec", "-T", "backup", "sh", "/backup.sh", "once");
  for (const { id, tag } of previous) docker("image", "tag", id, tag);
  const launch = () =>
    compose(
      "up",
      "-d",
      "--no-deps",
      "--no-build",
      "--pull",
      "never",
      "--force-recreate",
      "--wait",
      "--wait-timeout",
      "300",
      ...units,
    );
  let deployed = false;
  try {
    compose("build", ...units);
    deployed = true;
    launch();
    await probe();
  } catch (error) {
    try {
      for (const { tag, image } of previous) docker("image", "tag", tag, image);
      if (deployed) {
        launch();
        await probe();
      }
    } catch (recovery) {
      throw new AggregateError(
        [error, recovery],
        "Rollback could not be verified. Inspect the containers and saved image tags ending in :" +
          stamp,
      );
    }
    throw Error(
      deployed
        ? "Upgrade failed. Previous images restored and verified."
        : "Build failed. Previous tags restored and running containers preserved.",
      { cause: error },
    );
  }
  return previous.map((p) => p.tag);
}
