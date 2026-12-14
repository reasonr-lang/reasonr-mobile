// The runtime's own app: any model's app on the phone against an engine.
// EXPO_PUBLIC_ENGINE is the engine's address (http://10.0.2.2:8080 from the
// Android emulator to reasonrd dev on the machine), EXPO_PUBLIC_APP the
// model's app.
//
//   EXPO_PUBLIC_APP=Shop npm run android
//
// The mobile driver drives it through a deep link (reasonr://test?bridge=…).
import { StatusBar } from "expo-status-bar";
import { Root } from "@tycheg/reasonr-mobile";
import { primitives } from "@tycheg/reasonr-std-mobile";

const base = process.env.EXPO_PUBLIC_ENGINE ?? "http://10.0.2.2:8080";
const app = process.env.EXPO_PUBLIC_APP ?? "";

export default function Main() {
  return (
    <>
      <Root base={base} app={app} primitives={primitives} />
      <StatusBar style="dark" />
    </>
  );
}
