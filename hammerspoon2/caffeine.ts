import { toast } from "./toast.ts";

const SETTINGS_KEY = "caffeine.on";

const hidden = true;
const item = hs.menubar.create(hidden, "caffeine");
item.setIcon(HSImage.fromSymbol("wake"));
item.setTooltip("Caffeinated");
item.setClickCallback(toggle);

function set(on: boolean) {
  if (on) {
    hs.power.preventSleep("display");
    item.show();
  } else {
    hs.power.allowSleep("display");
    item.hide();
  }
  hs.userdefaults.set(SETTINGS_KEY, on);
}

export function toggle() {
  const on = !hs.power.isSleepPrevented("display");
  set(on);
  toast(on ? "Caffeinated" : "Decaffeinated", 1.5);
}

export function restore() {
  if (hs.userdefaults.get(SETTINGS_KEY)) set(true);
}
