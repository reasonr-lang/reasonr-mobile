// The mobile app shell (compiler plan 0044): sign-in, the manifest, a stack
// of screens over the app's menu, a screen with its data, the messages; the
// screens are the engine's, rendered by @reasonr/core with the
// phone's host. A model change needs no new build of the app.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { BackHandler, I18nManager, Image, Linking, Platform, Pressable, ScrollView, StatusBar, Text, TextInput, View } from "react-native";
import {
  Api, ApiError, BrandContext, LangContext, ScreenView, deviceLang, dir, pickLang, randomUUID, receipt, renderRoot, sendReceipts, setServedTexts, translate, withTenant,
  type Lang, type Login, type Manifest, type Msg, type Registry, type Screen, type ScreenData, type ScreenEnv, type Session, type Tour, type Value,
} from "@reasonr/core";
import { AssistantChat } from "./assistant";
import { Tours } from "./tours";
import { startBridge, testLink, type TestPage } from "./bridge";
import { LessonMode, lessonLink } from "./lesson";
import { labelProps } from "./host";
import { applyTheme, tokens } from "./theme";

export interface AppProps {
  /** The engine's address: http://10.0.2.2:8080 from the Android emulator. */
  base: string;
  /** The app of the model. */
  app: string;
  /** Primitive implementations: the platform's own over the catalog. */
  primitives: Registry;
  /** A session to start with: the test driver's. */
  session?: Session | null;
  /** A screen to start with, over the menu: the test driver's. */
  start?: Place;
  /** The shell around the content; a header and the content by default. */
  shell?: ComponentType<ShellProps>;
}

/** ShellProps are what a platform's shell gets. */
export interface ShellProps {
  title: string;
  user: string;
  canBack: boolean;
  back(): void;
  messages: ReactNode;
  content: ReactNode;
  onLogout(): void;
  /** The tenant's brand's logo (compiler plan 0053, U3), an absolute URL. */
  logo?: string;
}

/** A place of the stack: a screen and its parameters; none — the app's menu. */
export interface Place {
  screen: string;
  params: Record<string, Value>;
  after?: string;
}

/** testSession is the engine's test sign-in as an actor and roles (test mode only). */
export function testSession(opts: { actor?: string; id?: string; roles?: string[]; tenant?: string; label?: string }): Session {
  const parts: string[] = [];
  if (opts.actor && opts.id) parts.push(`actor=${opts.actor}:${opts.id}`);
  for (const r of opts.roles ?? []) parts.push(`role=${r}`);
  let auth = "Test " + parts.join(", ");
  if (opts.tenant) auth += ` tenant=${opts.tenant}`;
  const label = opts.label ?? [opts.actor && opts.id ? `${opts.actor} ${opts.id.slice(0, 8)}` : "", ...(opts.roles ?? [])].filter(Boolean).join(", ");
  return { authorization: auth, me: opts.actor ? opts.id : undefined, label };
}

export function App({ base, app, primitives, session: initial, start, shell }: AppProps) {
  const [session, setSession] = useState<Session | null>(initial ?? null);
  const [login, setLogin] = useState<Login | null>(null);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [stack, setStack] = useState<Place[]>(start ? [start] : []);
  const [msgs, setMsgs] = useState<(Msg & { id: number })[]>([]);
  const [problem, setProblem] = useState("");
  const [lang, setLang] = useState<Lang>(() => deviceLang() ?? "en");
  const [langs, setLangs] = useState<readonly string[] | undefined>();
  const api = useMemo(() => new Api(base, session, lang), [base, session, lang]);
  useEffect(() => {
    api.login().then(setLogin, (e) => setProblem(String(e)));
  }, [api]);
  // A tour whose steps act plays in the person's training tenant (compiler
  // plan 0059, R3), as on the web: their own sign-in in a tenant filled by
  // the tour's demo, under a banner, the menu first; the tour's end brings
  // them back. In test mode a new one each time, its test sign-in naming
  // it; elsewhere the person's of the day, which every call names.
  const [training, setTraining] = useState<{ tour: string; tenant: string; real: Session } | null>(null);
  const moving = useRef(false);
  const train = useMemo(() => {
    if (!login?.training || !session || training) return undefined;
    const test = session.authorization.startsWith("Test ");
    if (login.test && !test) return undefined;
    return async (t: Tour) => {
      if (moving.current) return;
      moving.current = true;
      try {
        const tenant = await api.training(app, t.name);
        setTraining({ tour: t.name, tenant, real: session });
        setStack([]);
        setSession(test && login.test ? { ...session, authorization: withTenant(session.authorization, tenant) } : { ...session, tenant });
      } finally {
        moving.current = false;
      }
    };
  }, [api, app, login, session, training]);
  const untrain = useCallback(() => {
    if (!training) return;
    setStack([]);
    setSession(training.real);
    setTraining(null);
    // A test mode's training tenant goes; the person's of the day stays till its reset.
    if (login?.test) void fetch(base + "/_test/tenants/" + encodeURIComponent(training.tenant), { method: "DELETE" }).catch(() => {});
  }, [base, training, login]);
  useEffect(() => {
    if (!session) return;
    api.manifest(app).then(setManifest, (e) => setProblem(e instanceof ApiError && e.status === 401 ? translate(lang, "signedOut") : String(e)));
  }, [api, app, session]);
  // The app's languages (plan 0053, U1): the phone's among them, else the
  // app's base language; the runtime's texts from the manifest.
  useEffect(() => {
    if (!manifest) return;
    applyTheme(manifest.theme);
    setServedTexts(manifest.lang, manifest.texts);
    const available = manifest.languages ?? [manifest.lang];
    setLangs(available);
    if (!available.includes(lang)) setLang(pickLang(available, manifest.lang));
  }, [manifest, lang]);
  // A language written right to left (U2): React Native lays the app out
  // so from its next start.
  useEffect(() => {
    const rtl = dir(lang) === "rtl";
    if (I18nManager.isRTL !== rtl) {
      I18nManager.allowRTL(rtl);
      I18nManager.forceRTL(rtl);
    }
  }, [lang]);
  // The receipts: the UI test driver reads them; an app whose manifest asks
  // for them sends them to the engine too.
  useEffect(() => {
    sendReceipts(manifest?.receipts ? (batch) => api.receipts(manifest.app, batch) : null);
    return () => sendReceipts(null);
  }, [api, manifest]);
  // A crash of the app is a receipt too (compiler plan 0048, O4); React
  // Native's handler still runs after it.
  useEffect(() => {
    const eu = (globalThis as unknown as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
    if (!eu) return;
    const previous = eu.getGlobalHandler();
    eu.setGlobalHandler((e, fatal) => {
      receipt("crash", "app");
      previous(e, fatal);
    });
    return () => eu.setGlobalHandler(previous);
  }, []);
  const navigate = useCallback((screen: string, params: Record<string, Value>) => {
    // The engine answers from another model (a rollout, compiler plan
    // 0046): the next screen comes with the new model's manifest.
    if (api.modelChanged) {
      api.modelChanged = false;
      api.model = undefined;
      api.manifest(app).then(setManifest, (e) => setProblem(String(e)));
    }
    setStack((s) => [...s, { screen, params }]);
  }, [api, app]);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length === 0) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [stack.length, back]);
  const say = useCallback((m: Msg) => {
    const id = Date.now() + Math.random();
    setMsgs((old) => [...old, { ...m, id }]);
    setTimeout(() => setMsgs((old) => old.filter((x) => x.id !== id)), 6000);
  }, []);
  const langState = useMemo(() => ({ lang, setLang, languages: langs }), [lang, langs]);
  if (problem) return <Centered><Text testID="problem">{problem}</Text></Centered>;
  if (!session) {
    if (!login) return <Centered><Text>…</Text></Centered>;
    if (login.test || login.demo?.length) return <TestLogin onLogin={setSession} />;
    return <Centered><Text testID="problem">Sign-in on the phone through the identity provider comes with a later stage</Text></Centered>;
  }
  if (!manifest) return <Centered><Text>…</Text></Centered>;
  const env0: ScreenEnv = {
    api, manifest, params: {}, states: manifest.states ?? {}, me: session.me, registry: primitives,
    view: { version: 1, app: manifest.app, screen: "", lang: manifest.lang, platform: "mobile", title: manifest.title, nodes: [], types: manifest.types, messages: manifest.messages },
    navigate, back, reload: () => {}, say, href: (s) => s,
  };
  const top = stack[stack.length - 1];
  const content = top
    ? <ScreenPage key={stack.length + top.screen + JSON.stringify(top.params)} env0={env0} place={top} />
    : <ScrollView testID={`menu:${manifest.app}`} contentContainerStyle={{ padding: 16 }}>{renderRoot(env0)}</ScrollView>;
  const messages = (
    <View style={{ position: "absolute", left: 12, right: 12, bottom: 24, gap: 8 }}>
      {msgs.map((m) => (
        <Message key={m.id} m={m} />
      ))}
    </View>
  );
  const Shell = shell ?? DefaultShell;
  return (
    <LangContext.Provider value={langState}>
      <BrandContext.Provider value={manifest.theme}>
      <Shell title={top ? "" : manifest.title} logo={manifest.theme?.logo && (manifest.theme.logo.startsWith("/") ? base + manifest.theme.logo : manifest.theme.logo)} user={session.label ?? ""} canBack={!!top} back={back} messages={messages} content={content}
        onLogout={() => { setSession(null); setManifest(null); setStack([]); }} />
      {/* The tours wait for the sign-in's answer: whether a tour that acts
          has a training tenant to move to is in it, and a tour starting
          before it would play on the person's own data. */}
      {login && <Tours key={training?.tenant ?? "home"} manifest={manifest} user={session.me ?? session.label ?? ""} screen={top?.screen ?? ""} navigate={(s) => navigate(s, {})}
        train={train} training={training?.tour} untrain={untrain} />}
      {training && (
        <View style={{ position: "absolute", top: (StatusBar.currentHeight ?? 0) + 8, alignSelf: "center", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: tokens.accent }}>
          {/* Below the system's status bar, which would hide it from the person and the driver. */}
          <Text {...labelProps({ testID: "training", accessibilityLabel: "training" })} style={{ color: "#fff", fontWeight: "600" }}>{translate(lang, "training")}</Text>
        </View>
      )}
      {login?.assistant && <AssistantChat api={api} />}
      </BrandContext.Provider>
    </LangContext.Provider>
  );
}

/** A message shown: an error or a notification, and its receipt. */
function Message({ m }: { m: Msg }) {
  useEffect(() => receipt(m.kind === "error" ? "error" : "notification", m.name), [m]);
  return (
    <View testID={`${m.kind}:${m.name}`} accessibilityLabel={`${m.kind}:${m.name}`}
      style={{ backgroundColor: m.kind === "error" ? tokens.danger : tokens.text, borderRadius: 8, padding: 12 }}>
      <Text style={{ color: "#fff" }}>{m.text}</Text>
    </View>
  );
}

/** The status bar's height on Android, where the app draws under it. */
const top = Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : 44;

/** SafeArea keeps the content out from under the status bar. */
function SafeArea({ children, style, testID }: { children: ReactNode; style?: object; testID?: string }) {
  return <View testID={testID} style={[{ flex: 1, paddingTop: top }, style]}>{children}</View>;
}

function Centered({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>{children}</View>;
}

/** A screen: the description by hash from the manifest and the data. */
function ScreenPage({ env0, place }: { env0: ScreenEnv; place: Place }) {
  const [view, setView] = useState<Screen | null>(null);
  const [data, setData] = useState<ScreenData | null>(null);
  const [problem, setProblem] = useState("");
  const [after, setAfter] = useState<string | undefined>(place.after);
  const { api, manifest } = env0;
  const load = useCallback((pos?: string) => {
    api.data(manifest.app, place.screen, place.params, pos).then(setData, (e) => {
      receipt("failed", place.screen);
      setProblem(String(e));
    });
  }, [api, manifest.app, place]);
  // The time from opening the screen to its first data (compiler plan 0048, O4).
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, [place.screen]);
  useEffect(() => {
    const hash = manifest.screens[place.screen];
    if (!hash) {
      setProblem(`The app has no screen ${place.screen}`);
      return;
    }
    api.screen(manifest.app, place.screen, hash).then(setView, (e) => {
      receipt("failed", place.screen);
      setProblem(String(e));
    });
    load(place.after);
  }, [api, manifest, place, load]);
  const opened = !!view && !!data;
  useEffect(() => {
    if (opened) receipt("screen", place.screen, Date.now() - openedAt.current);
  }, [opened, place.screen]);
  if (problem) return <Text testID="problem" style={{ padding: 16 }}>{problem}</Text>;
  if (!view || !data) return <Text style={{ padding: 16 }}>…</Text>;
  const env: ScreenEnv = {
    ...env0, view, params: place.params, states: data.nodes,
    reload: (pos) => { setAfter(pos); load(pos); },
    after: () => after,
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "600", color: tokens.text }}>{view.title}</Text>
      <ScreenView env={env} />
    </ScrollView>
  );
}

function DefaultShell({ title, user, canBack, back, messages, content, onLogout, logo }: ShellProps) {
  return (
    <SafeArea style={{ backgroundColor: tokens.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: tokens.card,
        borderBottomWidth: 1, borderBottomColor: tokens.line }}>
        {canBack && (
          <Pressable testID="back" accessibilityLabel="back" accessibilityRole="button" onPress={back}>
            <Text style={{ fontSize: 18, color: tokens.accent }}>‹</Text>
          </Pressable>
        )}
        {!canBack && logo && <Image testID="shell:logo" source={{ uri: logo }} style={{ width: 28, height: 28 }} resizeMode="contain" />}
        <Text style={{ flex: 1, fontSize: 18, fontWeight: "600", color: tokens.text }}>{title}</Text>
        <Pressable testID="logout" accessibilityLabel="logout" onPress={onLogout}>
          <Text style={{ color: tokens.muted }}>{user}</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>{content}</View>
      {messages}
    </SafeArea>
  );
}

/** The engine's test sign-in: as an actor, roles, a tenant. */
function TestLogin({ onLogin }: { onLogin(s: Session): void }) {
  const [actor, setActor] = useState("");
  const [id, setID] = useState(() => randomUUID());
  const [roles, setRoles] = useState("");
  const [tenant, setTenant] = useState("");
  const field = (rr: string, placeholder: string, value: string, set: (v: string) => void) => (
    <TextInput {...labelProps({ testID: rr, accessibilityLabel: rr })} placeholder={placeholder} value={value} onChangeText={set}
      autoCapitalize="none" style={{ borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 10, backgroundColor: tokens.card }} />
  );
  return (
    <SafeArea style={{ justifyContent: "center", padding: 24, gap: 10, backgroundColor: tokens.background }} testID="login">
      <Text style={{ fontSize: 18, fontWeight: "600" }}>Sign in as (test mode)</Text>
      {field("login:actor", "Actor: Customer", actor, setActor)}
      {field("login:id", "Identifier", id, setID)}
      {field("login:roles", "Roles: admin, support", roles, setRoles)}
      {field("login:tenant", "Tenant", tenant, setTenant)}
      <Pressable testID="login:submit" accessibilityLabel="login:submit" accessibilityRole="button"
        onPress={() => onLogin(testSession({ actor: actor || undefined, id, roles: roles.split(/[\s,]+/).filter(Boolean), tenant: tenant || undefined }))}
        style={{ backgroundColor: tokens.accent, borderRadius: 8, padding: 12 }}>
        <Text style={{ color: "#fff", textAlign: "center" }}>Sign in</Text>
      </Pressable>
    </SafeArea>
  );
}

/**
 * Root is the app the mobile driver drives, or a trainee takes a lesson in:
 * a deep link <scheme>://test/lesson?board=… puts it in the lesson mode
 * (lesson.tsx); a deep link
 * <scheme>://test?bridge=<address> hands it to the driver, whose pages it
 * shows (a fresh app each, signed in as the step's caller). Without one it
 * is the App.
 */
export function Root(props: AppProps) {
  const [page, setPage] = useState<TestPage | null>(null);
  const [lesson, setLesson] = useState<{ board: string; engine: string } | null>(null);
  useEffect(() => {
    let bridge = "";
    let stop: (() => void) | undefined;
    const take = (url: string | null | undefined) => {
      const l = lessonLink(url);
      if (l) return setLesson(l);
      const b = testLink(url);
      if (!b || b === bridge) return;
      stop?.();
      bridge = b;
      stop = startBridge(b, setPage);
    };
    void Linking.getInitialURL().then(take);
    const sub = Linking.addEventListener("url", (e) => take(e.url));
    return () => {
      sub.remove();
      stop?.();
    };
  }, []);
  if (page) return <App key={page.gen} {...props} base={page.base} app={page.app} session={page.session} start={page.start} />;
  if (lesson) return <LessonMode {...props} board={lesson.board} engine={lesson.engine} />;
  return <App {...props} />;
}

/** React Native's global error handler. */
interface ErrorUtilsLike {
  getGlobalHandler(): (e: unknown, fatal?: boolean) => void;
  setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void;
}
