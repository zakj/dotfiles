const MODIFIERS = ["cmd", "ctrl", "alt", "shift"] as const;
export type Modifier = (typeof MODIFIERS)[number];

// Event flags also include side-specific names, like "leftCmd", and caps lock.
export const modifiersIn = (flags: string[]) =>
  MODIFIERS.filter((mod) => flags.includes(mod));

const pressedAt = new Map<Modifier, number>();

export const cancelTaps = () => pressedAt.clear();

// Runs `onTap` when `mod` is pressed and released on its own within `timeout`
// seconds: no other modifiers, keys, or clicks.
export function modtap(mod: Modifier, timeout: number, onTap: () => void) {
  const {
    flagsChanged,
    keyDown,
    leftMouseDown,
    rightMouseDown,
    otherMouseDown,
  } = hs.eventtap.eventTypes;
  let held = modifiersIn(hs.eventtap.currentModifiers());

  function onFlagsChanged(flags: string[]) {
    const wasHeld = held;
    held = modifiersIn(flags);
    const start = pressedAt.get(mod);
    pressedAt.delete(mod);

    const now = hs.timer.absoluteTime() / 1e9;
    if (wasHeld.length === 0 && held.length === 1 && held[0] === mod) {
      pressedAt.set(mod, now);
    } else if (held.length === 0 && start !== undefined) {
      if (now - start < timeout) onTap();
    }
  }

  const listenOnly = true;
  hs.eventtap
    .addWatcher(
      [flagsChanged, keyDown, leftMouseDown, rightMouseDown, otherMouseDown],
      ({ code, flags }) => {
        if (code === flagsChanged) onFlagsChanged(flags);
        else cancelTaps();
        return undefined;
      },
      listenOnly,
    )
    ?.start();
}
