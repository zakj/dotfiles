import { Panel, textElement } from "./panel.ts";

const MARGIN = 20;
const GAP = 12;

type Toast = { panel: Panel; screen: HSScreen };

let toasts: Toast[] = [];

function restack() {
  const bottoms = new Map<string, number>();
  for (const { panel, screen } of toasts) {
    const { x, y, w, h } = screen.fullFrame;
    const right = x + w - MARGIN;
    const bottom = bottoms.get(screen.uuid) ?? y + h - MARGIN;
    const { frame } = panel;
    // A message too wide for the screen loses its end, not its start.
    panel.moveTo({
      x: Math.max(x + MARGIN, right - frame.w),
      y: bottom - frame.h,
    });
    bottoms.set(screen.uuid, bottom - frame.h - GAP);
  }
}

function dismiss(panel: Panel) {
  if (!toasts.some((t) => t.panel === panel)) return;
  toasts = toasts.filter((t) => t.panel !== panel);
  restack();
  panel.destroy();
}

// Stays until it's clicked, or for `duration` seconds.
export function toast(message: string, duration?: number) {
  const screen = hs.screen.main();
  if (!screen) return;

  const panel = new Panel(() => dismiss(panel));
  const text = textElement(message, { textSize: 16, textColor: { white: 0 } });
  panel.setContent([text], { x: 16, y: 8 });

  toasts.push({ panel, screen });
  restack();
  panel.show();
  if (duration !== undefined) hs.timer.doAfter(duration, () => dismiss(panel));
}
