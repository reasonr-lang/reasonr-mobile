// The runtime's own look: the tokens a platform's catalog replaces with its
// theme's.
import type { Theme } from "@tycheg/reasonr-core";

export const tokens = {
  accent: "#1677ff",
  text: "#1f1f1f",
  muted: "#6b7280",
  line: "#d9d9d9",
  card: "#ffffff",
  background: "#f5f5f5",
  danger: "#d4380d",
};

const own = { ...tokens };

/**
 * applyTheme puts the tenant's brand into the tokens (compiler plan 0053,
 * U3): the screens read them as they render, so the app renders anew
 * after it; no theme — the runtime's own look.
 */
export function applyTheme(theme: Theme | undefined) {
  Object.assign(tokens, own);
  const t = theme?.tokens ?? {};
  if (t.primary) tokens.accent = t.primary;
  if (t.text) tokens.text = t.text;
  if (t.muted) tokens.muted = t.muted;
  if (t.line) tokens.line = t.line;
  if (t.surface) tokens.card = t.surface;
  if (t.background) tokens.background = t.background;
  if (t.danger) tokens.danger = t.danger;
}
