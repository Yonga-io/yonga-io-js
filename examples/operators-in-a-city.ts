// Which operators serve İzmir, and how many stations each has: one request.
import { Yonga, YongaAuthError, YongaConfigError } from "yonga-js";

try {
  const yonga = new Yonga();
  const { data, meta } = await yonga.stations.groupByNetwork({ city: "izmir" });
  console.log(`${meta.total_results} stations across ${meta.total_groups} networks`);
  for (const row of data.slice(0, 10)) console.log(row.station_count, row.network.name);
} catch (err) {
  // A missing or refused token: say so in one line instead of a stack trace.
  if (err instanceof YongaConfigError || err instanceof YongaAuthError) {
    console.error(err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
