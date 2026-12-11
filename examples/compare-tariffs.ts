// AC and DC tariffs of two networks, with the date each was last checked.
import { Yonga } from "yonga-js";

const yonga = new Yonga();
for (const slug of ["zes", "esarj"]) {
  const { data } = await yonga.networks.pricing(slug);
  console.log(data.name, { ac: data.fiyat_ac, dc: data.fiyat_dc_fast, ultra: data.fiyat_dc_ultra_fast });
  console.log("  ", data.fiyat_desc);
}
