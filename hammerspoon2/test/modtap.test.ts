import assert from "node:assert/strict";
import { test } from "node:test";
import { modtap } from "../modtap.ts";

type Event = { code: string; flags: string[] };

let now = 0;
let send: (event: Event) => void;
Object.assign(globalThis, {
  hs: {
    timer: { absoluteTime: () => now * 1e9 },
    eventtap: {
      eventTypes: {
        flagsChanged: "flags",
        keyDown: "key",
        leftMouseDown: "left",
        rightMouseDown: "right",
        otherMouseDown: "middle",
      },
      currentModifiers: () => [],
      addWatcher(types: string[], callback: typeof send) {
        send = (event) => {
          if (types.includes(event.code)) callback(event);
        };
        return { start() {} };
      },
    },
  },
});

let taps = 0;
modtap("ctrl", 0.3, () => taps++);

const mods = (...flags: string[]) => ({ code: "flags", flags });
function tapsAfter(...events: Event[]) {
  taps = 0;
  events.forEach(send);
  return taps;
}

test("a quick press and release is a tap", () => {
  assert.equal(tapsAfter(mods("ctrl", "leftCtrl"), mods()), 1);
});

test("holding is not a tap", () => {
  send(mods("ctrl"));
  now += 0.5;
  assert.equal(tapsAfter(mods()), 0);
});

test("a key or click cancels the tap", () => {
  for (const code of ["key", "left", "right", "middle"]) {
    const other = { code, flags: ["ctrl"] };
    assert.equal(tapsAfter(mods("ctrl"), other, mods()), 0);
  }
});

test("another modifier cancels the tap, whatever the order", () => {
  const [ctrl, shift, both] = [
    mods("ctrl"),
    mods("shift"),
    mods("ctrl", "shift"),
  ];
  assert.equal(tapsAfter(ctrl, both, ctrl, mods()), 0);
  assert.equal(tapsAfter(ctrl, both, shift, mods()), 0);
  assert.equal(tapsAfter(shift, both, shift, mods()), 0);
});
