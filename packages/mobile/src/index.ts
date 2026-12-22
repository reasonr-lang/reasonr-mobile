// @reasonr/mobile is the ReasonR mobile runtime (compiler plan 0044):
// the phone's shell over @reasonr/core and its host. Primitive
// implementations get the same properties as the web's (the interfaces of
// reasonr build --ui-types) and put the rr labels on their elements as the
// testID and the accessibility label (labelProps).
import "./crypto";

export * from "@reasonr/core";
export { Auto, labelProps, mobileHost, setSaveFile, valueAttr, type SaveFile } from "./host";
export { App, Root, testSession, type AppProps, type Place, type ShellProps } from "./App";
export { parsePath, startBridge, testLink, type TestPage } from "./bridge";
export { AssistantChat } from "./assistant";
export { LessonMode, lessonLink } from "./lesson";
export { Tours, startable, type TourProgress, type ToursProps } from "./tours";
export { Hint, showHints, useHints } from "./hints";
export { applyTheme, tokens } from "./theme";
