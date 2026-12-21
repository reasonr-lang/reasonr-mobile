# reasonr-mobile

[![CI](https://github.com/reasonr-lang/reasonr-mobile/actions/workflows/ci.yml/badge.svg)](https://github.com/reasonr-lang/reasonr-mobile/actions/workflows/ci.yml) [![coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Freasonr-lang%2Freasonr-site%2Fstatus%2Freasonr-mobile%2Fcoverage.json)](https://reasonr.dev/status/) [![tests](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Freasonr-lang%2Freasonr-site%2Fstatus%2Freasonr-mobile%2Ftests.json)](https://reasonr.dev/status/) [![release](https://img.shields.io/github/v/tag/reasonr-lang/reasonr-mobile?filter=v*&label=release)](https://github.com/reasonr-lang/reasonr-mobile/tags) [![license](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

The ReasonR mobile runtime on React Native with Expo ([plan 0044](https://github.com/reasonr-lang/reasonr-compiler/blob/main/docs/plans/0044-mobile.md)): an app's screens served by the engine, rendered on the phone by the same core as the web's (`@reasonr/core`).

| Package | What it is |
|---|---|
| `@reasonr/mobile` | The runtime: the app shell (the test sign-in, the manifest, a stack of screens over the app's menu, the messages), the phone's host (a label is the element's `testID` and accessibility label, which Appium finds on Android and iOS), the automatic UI; the build tool `reasonr-mobile` |
| `@reasonr/std-mobile` | The standard catalog on React Native: the same properties as the web's catalog; `primitives.json` lists what it implements |
| `app/` | The runtime's own app: any model's app against an engine |
| `driver/` | The mobile test driver (Go, linked by `reasonrd`): `reasonrd test --driver mobile` runs a model's tests through its apps for phones on an emulator or a simulator, by Appium and the app's test bridge |

## Use

```sh
npm install
npm test                                   # the runtime's and the catalog's tests (jest-expo)
reasonrd dev --test model/src &            # an engine in test mode
EXPO_PUBLIC_APP=Shop npm run android -w app   # the app on the Android emulator (http://10.0.2.2:8080)
```

A platform's interface for phones (`mobile/` of its interface part):

```sh
reasonr-mobile types --model ../model/src  # the primitives' interfaces, the web's
reasonr-mobile manifest                    # reasonr-mobile.json: the engine's check (ingress.ui.mobile)
reasonr-mobile dev --app Rider             # the app on the emulator
```

## The driver

```sh
reasonrd mobile install                    # Appium and its Android driver (--platform ios|all)
reasonr-mobile build --platform android    # build/app.apk: the app with its JavaScript inside
reasonrd test --driver mobile --app build/app.apk --scheme reasonr model/src   # on the running emulator
```

A step's place is the web driver's (`reasonr-web/driver/places`): the same screen, row, inputs and submit. Appium finds the runtime's labels (the testID: the resource-id on Android, the identifier on iOS) and taps them; the app's test bridge — a deep link `<scheme>://test?bridge=…` in the engine's test mode — signs each step in as its caller, reaches the core's hooks and gives the app API's answers. A caller whose apps are not for phones acts through the API. The build lets the app reach the machine without TLS only at `localhost` and `10.0.2.2`.

## Stages

| Stage | Status |
|---|---|
| M1. The runtime, the catalog, the build tool, the platform's check | in progress: the runtime and 23 standard primitives with their tests; the engine's check of `@platforms(…, mobile)` |
| M2. The driver on Android (Appium) | done 2026-12-14: the template's tests green on the emulator with `make test-mobile` |
| M3–M4. The pilot's Driver and Rider | — |
| M5. iOS and CI | — |
