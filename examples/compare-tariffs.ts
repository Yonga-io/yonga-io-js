// AC and DC tariffs of two networks, with the date each was last checked.
import { Yonga, YongaAuthError, YongaConfigError } from "yonga-js";

try {
  const yonga = new Yonga();
  for (const slug of ["zes", "esarj"]) {
    const { data } = await yonga.networks.pricing(slug);
    console.log(data.name, { ac: data.fiyat_ac, dc: data.fiyat_dc_fast, ultra: data.fiyat_dc_ultra_fast });
    console.log("  ", data.fiyat_desc);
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
