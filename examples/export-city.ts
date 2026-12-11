// Every public station in one city, as CSV with numeric coordinates.
// One request per 100 stations: mind your quota.
import { toBool, toCoordinates, Yonga, YongaAuthError, YongaConfigError } from "yonga-js";

try {
  const yonga = new Yonga();
  console.log("id,name,network,latitude,longitude,green,sockets");
  for await (const s of yonga.stations.iterate({
    city: "bilecik",
    service_type: "public",
    fields: "summary",
    limit: 100,
  })) {
    const c = toCoordinates(s);
    console.log(
      [
        s.id,
        JSON.stringify(s.name),
        s.network?.slug ?? "",
        c?.latitude ?? "",
        c?.longitude ?? "",
        toBool(s.is_green_station),
        s.sockets_summary.total,
      ].join(","),
    );
  }
} catch (err) {
  // A missing or refused token: say so in one line instead of a stack trace.
  if (err instanceof YongaConfigError || err instanceof YongaAuthError) {
    console.error(err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
