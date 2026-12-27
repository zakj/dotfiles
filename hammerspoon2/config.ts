import { type App, isInstalled, open } from "./apps.ts";
import * as caffeine from "./caffeine.ts";
import type { Keymap } from "./keymap.ts";
import * as layout from "./layout.ts";
import { LeaderKey } from "./leaderkey.ts";
import { modtap } from "./modtap.ts";
import { toast } from "./toast.ts";

const pressSystemKey = (name: string) => () =>
  hs.eventtap.systemKeyStroke(name);

async function toggleAppearance() {
  const { success, raw } = await hs.osascript.applescript(
    'tell application "System Events" to tell appearance preferences to set dark mode to not dark mode',
  );
  if (success) return;
  console.error(raw);
  toast("Could not toggle appearance", 3);
}

const GAP = 10;
const PRIMARY_WIDTH = 1440;
const primary: layout.Rule = {
  largest: { x: 0, y: 0, w: PRIMARY_WIDTH, bottom: 0 },
};
const externalLayout: layout.Layout = {
  Ardia: primary,
  Chrome: primary,
  Claude: primary,
  Finder: { w: 900, h: 450 },
  kitty: {
    largest: { x: PRIMARY_WIDTH + GAP, y: GAP, right: GAP, bottom: GAP },
  },
  Messages: { x: GAP, bottom: GAP, w: 850, h: 850 },
  Obsidian: { x: "center", y: "center", w: 900, h: 1100 },
  Slack: {
    largest: { x: 0, y: 1 / 5, w: 1100, bottom: 0 },
    rest: { x: 1100 + GAP, y: 1 / 5, w: 550, h: 950 },
  },
};
const laptopLayout: layout.Layout = {
  ...externalLayout,
  kitty: { right: 0, w: 1100, y: 0, bottom: 0 },
  Slack: {
    largest: { x: 0, y: GAP, w: 1100, bottom: 0 },
    rest: { y: GAP, w: 550, right: 0, bottom: 0 },
  },
};

function autoLayout() {
  const isBuiltIn = hs.screen.main()?.name.startsWith("Built-in");
  layout.apply(isBuiltIn ? laptopLayout : externalLayout);
}

const appBindings = (apps: Record<string, App>): Keymap =>
  Object.fromEntries(
    Object.entries(apps)
      .filter(([, app]) => isInstalled(app))
      .map(([key, app]) => [key, { desc: app, run: () => open(app) }]),
  );

const focusGroup: Keymap = {
  ...appBindings({
    a: "Ardia",
    c: "Calendar",
    d: "Claude",
    f: "Finder",
    i: "Music",
    l: "Slack",
    m: "Messages",
    n: "Obsidian",
    t: "kitty",
    z: "Zoom",
  }),
  h: { desc: "Hammerspoon", run: () => hs.openConsole() },
};
const systemGroup: Keymap = {
  a: { desc: "Toggle system appearance", run: toggleAppearance },
  c: { desc: "Toggle caffeinate", run: caffeine.toggle },
  l: { desc: "Lock screen", run: () => hs.power.lockScreen() },
  ...appBindings({ ",": "System Settings" }),
  h: { desc: "Reload Hammerspoon", run: () => hs.reload() },
};
const windowGroup: Keymap = {
  a: { desc: "Auto layout", run: autoLayout },
  c: { desc: "Center", run: layout.placeFocused({ x: "center", y: "center" }) },
  m: {
    desc: "Maximize",
    run: layout.placeFocused({ x: 0, y: 0, right: 0, bottom: 0 }),
  },
  r: { desc: "Restore", run: layout.restore },
  s: {
    desc: "Reasonable size",
    run: layout.placeFocused({ x: "center", y: "center", w: 1320, h: 945 }),
  },
  t: {
    desc: "Wide terminal",
    run: () =>
      layout.apply({ kitty: { right: GAP, y: GAP, bottom: GAP, w: 1770 } }),
  },
};
const audioGroup: Keymap = {
  space: { desc: "Play/pause", run: pressSystemKey("PLAY") },
  h: { desc: "Previous track", run: pressSystemKey("PREVIOUS") },
  l: { desc: "Next track", run: pressSystemKey("NEXT") },
  k: { desc: "Increase volume", run: pressSystemKey("SOUND_UP"), sticky: true },
  j: {
    desc: "Decrease volume",
    run: pressSystemKey("SOUND_DOWN"),
    sticky: true,
  },
  m: { desc: "Mute", run: pressSystemKey("MUTE") },
};

const leader = new LeaderKey(["cmd", "ctrl", "alt", "shift"], "1", {
  e: {
    desc: "Emoji picker",
    run: () => hs.eventtap.keyStroke(["ctrl", "cmd"], "space"),
  },
  t: { desc: "Terminal", run: () => open("kitty") },
  f: { desc: "Focus", children: focusGroup },
  s: { desc: "System", children: systemGroup },
  v: { desc: "Audio", children: audioGroup },
  w: { desc: "Windows", children: windowGroup },
});

modtap("cmd", 0.15, () => leader.toggle());

const hasProgrammableKeyboard = hs.usb
  .attachedDevices()
  .some(
    ({ vendorName, productName }) =>
      vendorName === "Keebio" ||
      productName === "Keychron K7 Pro" ||
      vendorName == "NuPhy",
  );
if (!hasProgrammableKeyboard) {
  modtap("ctrl", 0.3, () => hs.eventtap.keyStroke([], "escape"));
}

caffeine.restore();
toast("Hammerspoon loaded.", 1.5);
