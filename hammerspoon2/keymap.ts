export type Action = {
  desc: string;
  run: () => void;
  // Sticky actions run while the leader key is still capturing keys, so any
  // keystrokes they post are consumed instead of typed.
  sticky?: boolean;
};
export type Group = { desc: string; children: Keymap };
// The info panel lists keys in the order they're written here, except that
// JavaScript puts digits first.
export type Keymap = { [key: string]: Action | Group };

export type Step = { key: string; group: Group };

export type Command =
  | { type: "exit" | "back" | "toggleInfo" | "ignore" | "invalid" }
  | { type: "enter"; step: Step }
  | { type: "run"; action: Action; exit: boolean };

export type KeyPress = { key: string | undefined; mods: string[] };

const sameMods = (a: string[], b: string[]) =>
  a.length === b.length && a.every((mod) => b.includes(mod));

export const isHotkey = (press: KeyPress, hotkey: KeyPress) =>
  press.key === hotkey.key && sameMods(press.mods, hotkey.mods);

// Holding cmd inverts an action's stickiness.
export function interpret({ key, mods }: KeyPress, keymap: Keymap): Command {
  if (key === undefined) return { type: "ignore" };
  if (key === "escape") return { type: "exit" };
  if (key === "delete") return { type: "back" };
  if (key === "/" && mods.includes("shift")) return { type: "toggleInfo" };

  const binding = Object.hasOwn(keymap, key) ? keymap[key] : undefined;
  if (!binding) return { type: "invalid" };
  if ("children" in binding) {
    return { type: "enter", step: { key, group: binding } };
  }
  const sticky = binding.sticky ?? false;
  const exit = sticky === sameMods(mods, ["cmd"]);
  return { type: "run", action: binding, exit };
}
