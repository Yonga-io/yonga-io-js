// Every error is a typed class; rate limits are retried for you.
import {
  Yonga,
  YongaAuthError,
  YongaConfigError,
  YongaNotFoundError,
  YongaQuotaExceededError,
  YongaRateLimitError,
} from "yonga-js";

const yonga = new Yonga({ maxRetries: 2 });
try {
  await yonga.networks.get("neva"); // wrong slug: it is neva-sarj
} catch (err) {
  if (err instanceof YongaNotFoundError) {
    const { data } = await yonga.networks.list({ search_term: "neva" });
    console.log(
      "Not found. Did you mean:",
      data.map((n) => n.slug),
    );
  } else if (err instanceof YongaConfigError || err instanceof YongaAuthError) {
    console.error(err.message); // no token, or the token was refused
    process.exitCode = 1;
  } else if (err instanceof YongaQuotaExceededError) {
    console.log("Monthly quota spent until", err.resetsAt);
  } else if (err instanceof YongaRateLimitError) {
    console.log("Still rate limited after retries; wait", err.retryAfter, "s");
  } else {
    throw err;
  }
}
