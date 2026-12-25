import type { Action, Group, Keymap, Step } from "./keymap.ts";
import {
  centerIn,
  type Element,
  textElement,
  type TextStyle,
} from "./panel.ts";
import type { Rect } from "./placement.ts";

const INDICATOR_SIZE = 92;
const KEY_SIZE = 24;
const GAP = 8;
const LABEL_X = KEY_SIZE + GAP;

const KEY_SYMBOLS: Record<string, string> = {
  return: "↩",
  space: "␣",
  tab: "⇥",
};

export function indicatorContent(path: Step[]): Element[] {
  const square: Rect = { x: 0, y: 0, w: INDICATOR_SIZE, h: INDICATOR_SIZE };
  const text = textElement(path.map((step) => step.key).join("") || "●", {
    textSize: 24,
    textWeight: "bold",
    textColor: { white: 0, alpha: 0.9 },
  });
  return [
    // Never drawn, but Panel sizes itself to its elements, so this keeps it
    // square whatever the text.
    { type: "rectangle", action: "skip", frame: square },
    centerIn(square, text),
  ];
}

function infoRow(key: string, binding: Action | Group, y: number): Element[] {
  const isGroup = "children" in binding;
  const style: TextStyle = { textSize: 13, textColor: { white: 0 } };
  const keyBox: Rect = { x: 0, y, w: KEY_SIZE, h: KEY_SIZE };
  const keyText = textElement(KEY_SYMBOLS[key] ?? key, {
    ...style,
    textWeight: "bold",
  });
  const label = textElement(
    isGroup ? `› ${binding.desc}` : binding.desc,
    style,
  );
  const dotRadius = KEY_SIZE / 6;
  const stickyDot: Element = {
    type: "circle",
    action: "fill",
    fillColor: { white: 0.6 },
    radius: dotRadius,
    center: { x: KEY_SIZE - dotRadius / 2, y: y + KEY_SIZE - dotRadius / 2 },
  };

  return [
    {
      type: "rectangle",
      action: "strokeAndFill",
      strokeColor: { white: 0, alpha: 0.2 },
      fillColor: { white: 1, alpha: 0.5 },
      roundedRectRadii: 5,
      frame: keyBox,
    },
    ...(!isGroup && binding.sticky ? [stickyDot] : []),
    centerIn(keyBox, keyText),
    centerIn({ ...keyBox, x: LABEL_X, w: label.frame.w }, label),
  ];
}

export function infoContent(path: Step[], keymap: Keymap): Element[] {
  const rowsFrom = (top: number) =>
    Object.entries(keymap).flatMap(([key, binding], i) =>
      infoRow(key, binding, top + i * (KEY_SIZE + GAP)),
    );
  if (path.length === 0) return rowsFrom(0);

  const header = textElement(
    path.map((step) => step.group.desc).join(" › "),
    { textSize: 12, textColor: { white: 0.4 } },
    { x: LABEL_X, y: 0 },
  );
  return [header, ...rowsFrom(header.frame.h + GAP)];
}
