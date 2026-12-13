// React Native has no Web Crypto: the core's identifiers (randomUUID) take
// it from globalThis.crypto, which expo-crypto gives.
import * as Crypto from "expo-crypto";

const g = globalThis as unknown as { crypto?: Record<string, unknown> };
if (typeof g.crypto?.getRandomValues !== "function") {
  g.crypto = { ...(g.crypto ?? {}), getRandomValues: Crypto.getRandomValues, randomUUID: Crypto.randomUUID };
}
