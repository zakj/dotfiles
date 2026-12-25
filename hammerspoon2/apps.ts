import { toast } from "./toast.ts";

const bundleIDs = {
  Ardia: "com.ardia.browser",
  Calendar: "com.apple.iCal",
  Chrome: "com.google.Chrome",
  Claude: "com.anthropic.claudefordesktop",
  Finder: "com.apple.finder",
  kitty: "net.kovidgoyal.kitty",
  Messages: "com.apple.MobileSMS",
  Music: "com.apple.Music",
  Obsidian: "md.obsidian",
  Slack: "com.tinyspeck.slackmacgap",
  "System Settings": "com.apple.systempreferences",
  Zoom: "us.zoom.xos",
} as const;

export type App = keyof typeof bundleIDs;

export const isInstalled = (app: App) =>
  hs.application.pathForBundleID(bundleIDs[app]) !== null;

export const visibleWindows = (app: App) =>
  hs.application.matchingBundleID(bundleIDs[app])?.visibleWindows ?? [];

export async function open(app: App) {
  if (!(await hs.application.launchOrFocus(bundleIDs[app]))) {
    toast(`Could not open ${app}`, 3);
  }
}
