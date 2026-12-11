// Every public station in one city, as CSV with numeric coordinates.
// One request per 100 stations: mind your quota.
import { toBool, toCoordinates, Yonga } from "yonga-js";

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
