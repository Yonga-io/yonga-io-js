// DC chargers within 3 km of central Istanbul.
// Run: YONGA_API_TOKEN=... node examples/quickstart.ts
import { Yonga } from "yonga-js";

const yonga = new Yonga(); // reads YONGA_API_TOKEN
const { data } = await yonga.stations.nearby({
  latitude: 41.0082,
  longitude: 28.9784,
  radius: 3,
  socket_type: "DC",
});
console.log(data.map((s) => [s.name, s.distance, s.sockets_summary.total]));
