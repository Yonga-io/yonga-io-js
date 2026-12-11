// Which operators serve İzmir, and how many stations each has: one request.
import { Yonga } from "yonga-js";

const yonga = new Yonga();
const { data, meta } = await yonga.stations.groupByNetwork({ city: "izmir" });
console.log(`${meta.total_results} stations across ${meta.total_groups} networks`);
for (const row of data.slice(0, 10)) console.log(row.station_count, row.network.name);
