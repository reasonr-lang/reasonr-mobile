// The tours on the phone (compiler plan 0059, R5), the web's player on
// React Native: a first visit's or a flag's tour starts once, a step opens
// its screen when it needs no parameters and shows its text in a panel
// over the app with Next and Skip, a step that acts waits for its place's
// command; the help button lists the tours. The labels are the UI tests'
// (tour:step, tour:text, tour:next, tour:skip, help, help:tour:<name>). The
// progress is the app's while it runs, and the model's when the app has
// TourProgress beside the menu (plan 0059, R4).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import {
  mergeMarks, onCommandDone, onTourKeeper, receipt, tourKeeper, toursStartThemselves,
  type Manifest, type Tour, type TourKeeper,
} from "@reasonr/core";
import { labelProps } from "./host";
import { showHints, useHints } from "./hints";
import { tokens } from "./theme";

const label = (rr: string) => labelProps({ testID: rr, accessibilityLabel: rr });

/** The tours a person finished or skipped, by app and person: kept while the app runs. */
export interface TourProgress {
  done: string[];
  skipped: string[];
}

const progress = new Map<string, TourProgress>();

const forgotten = new Set<() => void>();

/** forgetTours forgets every person's progress: a UI test's new page is a new phone. */
export function forgetTours(): void {
  progress.clear();
  forgotten.forEach((f) => f());
}

function progressOf(app: string, user: string): TourProgress {
  return progress.get(app + "." + user) ?? { done: [], skipped: [] };
}

/** shortName is a screen's name without its bounded context. */
function shortName(s: string): string {
  return s.slice(s.lastIndexOf(".") + 1);
}

function sameScreen(a: string, b: string): boolean {
  return a === b || shortName(a) === shortName(b);
}

/** startable are the tours that start by themselves now: first visits, flags turned on. */
export function startable(tours: Tour[], features: string[], p: TourProgress): Tour[] {
  return tours.filter((t) => !p.done.includes(t.name) && !p.skipped.includes(t.name) &&
    (t.first || (t.feature !== undefined && features.includes(t.feature))));
}

/** What the player needs from the app: its manifest, who, where, how to open a screen. */
export interface ToursProps {
  /** The app's manifest: its tours. */
  manifest: Manifest;
  /** Who the progress is kept for: the signed-in person. */
  user: string;
  /** The screen open now; "" — the menu. */
  screen: string;
  /** Opens a screen without parameters. */
  navigate(screen: string): void;
  /** Moves the person to a training tenant for a tour whose steps act (compiler plan 0059, R3, as the web); none — it plays where they are. */
  train?(tour: Tour): Promise<void>;
  /** The tour playing in the training tenant now: it goes on there. */
  training?: string;
  /** Brings the person back from the training tenant. */
  untrain?(): void;
}

/** Tours plays the app's tours and keeps the help button. */
export function Tours({ manifest, user, screen, navigate, train, training, untrain }: ToursProps) {
  const tours = useMemo(() => manifest.tours ?? [], [manifest]);
  const [p, setP] = useState<TourProgress>(() => progressOf(manifest.app, user));
  const [tour, setTourState] = useState<Tour | null>(() => (manifest.tours ?? []).find((t) => t.name === training) ?? null);
  // A tour that acts moves to its training tenant first, never the
  // person's real data; the player comes back with the app's new manifest
  // and goes on with it there.
  const setTour = useCallback((t: Tour | null) => {
    if (t && train && t.steps.some((s) => s.do)) {
      train(t).catch((e) => (console.warn("the training tenant:", e), setTourState(t)));
      return;
    }
    setTourState(t);
  }, [train]);
  const [step, setStep] = useState(0);
  const [acted, setActed] = useState(false);
  const [menu, setMenu] = useState(false);
  const hints = useHints();
  useEffect(() => {
    const f = () => {
      setP({ done: [], skipped: [] });
      setTourState(null);
    };
    forgotten.add(f);
    return () => void forgotten.delete(f);
  }, []);

  // The model's progress: a tour does not start by itself before it
  // answered; not the training tenant's, whose tours are recorded at home
  // when the person is back.
  const [home, setKeeper] = useState<TourKeeper | null>(() => tourKeeper());
  useEffect(() => {
    setKeeper(tourKeeper());
    return onTourKeeper(() => setKeeper(tourKeeper()));
  }, []);
  const keeper = training ? null : home;
  const [syncedWith, setSyncedWith] = useState<TourKeeper | null | undefined>(undefined);
  useEffect(() => {
    if (!keeper) {
      setSyncedWith(null);
      return;
    }
    let gone = false;
    keeper.load()
      .then((remote) => {
        if (gone) return;
        const { marks, missing } = mergeMarks(progressOf(manifest.app, user), { done: remote.done ?? [], skipped: remote.skipped ?? [] });
        progress.set(manifest.app + "." + user, marks);
        setP(marks);
        for (const m of missing) keeper.save(m.tour, m.skipped).catch(() => {});
      })
      .catch((e) => console.warn("the tours' progress:", e))
      .finally(() => !gone && setSyncedWith(keeper));
    return () => {
      gone = true;
    };
  }, [keeper, manifest.app, user]);
  const synced = syncedWith === keeper;

  useEffect(() => {
    if (tour || !synced || !toursStartThemselves()) return;
    const next = startable(tours, manifest.features ?? [], p)[0];
    if (next) {
      setTour(next);
      setStep(0);
      setActed(false);
    }
  }, [tours, manifest.features, p, tour, synced]);

  const finish = useCallback((how: "done" | "skipped") => {
    if (!tour) return;
    const np = { ...p, [how]: [...p[how].filter((n) => n !== tour.name), tour.name] };
    receipt("tour", `${tour.name}#${how}`);
    progress.set(manifest.app + "." + user, np);
    setP(np);
    keeper?.save(tour.name, how === "skipped").catch(() => {});
    setTourState(null);
    if (training) untrain?.();
  }, [tour, p, manifest.app, user, keeper, training, untrain]);

  const cur = tour?.steps[step];
  useEffect(() => {
    if (tour && cur) receipt("tour", `${tour.name}#${step + 1}`);
  }, [tour, cur, step]);
  useEffect(() => {
    if (cur && !sameScreen(cur.screen, screen) && manifest.screens[cur.screen] !== undefined) navigate(cur.screen);
  }, [cur, screen, manifest.screens, navigate]);
  // A step that acts waits for the command at its place.
  useEffect(() => {
    if (!cur?.do) return;
    return onCommandDone((d) => {
      if (sameScreen(d.screen, cur.screen) && (cur.node === undefined || d.node === cur.node)) setActed(true);
    });
  }, [cur]);

  const next = () => {
    if (!tour) return;
    if (step + 1 >= tour.steps.length) finish("done");
    else {
      setStep(step + 1);
      setActed(false);
    }
  };

  const here = cur ? sameScreen(cur.screen, screen) : false;
  const waiting = !!cur?.do && !acted;
  const text = cur ? (cur.do && acted && cur.then ? cur.then : cur.text) : "";
  return (
    <>
      {tour && cur && (
        <View {...label("tour:step")} style={{ position: "absolute", left: 12, right: 12, bottom: 160, padding: 14, borderRadius: 12,
          backgroundColor: tokens.card, borderWidth: 1, borderColor: tokens.accent, gap: 8 }}>
          {tour.title ? <Text style={{ fontWeight: "600", color: tokens.text }}>{tour.title}</Text> : null}
          <Text {...label("tour:text")} style={{ color: tokens.text }}>{here ? text : `Open ${shortName(cur.screen)}`}</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: tokens.muted, fontSize: 12 }}>{step + 1} / {tour.steps.length}</Text>
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Pressable {...label("tour:skip")} accessibilityRole="button" onPress={() => finish("skipped")}>
                <Text style={{ color: tokens.muted }}>Skip</Text>
              </Pressable>
              <Pressable {...label("tour:next")} accessibilityRole="button" disabled={waiting || !here} onPress={next}>
                <Text style={{ color: waiting || !here ? tokens.muted : tokens.accent, fontWeight: "600" }}>
                  {step + 1 >= tour.steps.length ? "Done" : "Next"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {(tours.length > 0 || hints.any) && (
        <Pressable {...label("help")} accessibilityRole="button" onPress={() => setMenu(true)}
          style={{ position: "absolute", left: 16, bottom: 96, width: 40, height: 40, borderRadius: 20, backgroundColor: tokens.accent,
            alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 18 }}>?</Text>
        </Pressable>
      )}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable onPress={() => setMenu(false)} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,.3)" }}>
          <View {...label("help:menu")} style={{ backgroundColor: tokens.card, padding: 16, gap: 12, borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
            {tours.map((t) => (
              <Pressable key={t.name} {...label("help:tour:" + t.name)} accessibilityRole="button"
                onPress={() => { setTour(t); setStep(0); setActed(false); setMenu(false); }}>
                <Text style={{ color: tokens.text, fontSize: 16 }}>{t.title ?? t.name}{p.done.includes(t.name) ? " ✓" : ""}</Text>
              </Pressable>
            ))}
            {hints.any && (
              <Pressable {...label("help:hints")} accessibilityRole="switch" accessibilityState={{ checked: hints.shown }}
                onPress={() => { showHints(!hints.shown); setMenu(false); }}>
                <Text style={{ color: tokens.text, fontSize: 16 }}>{hints.shown ? "Hide hints" : "Show hints"}</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
