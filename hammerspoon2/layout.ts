import { type App, visibleWindows } from "./apps.ts";
import { type Placement, type Rect, resolve, sameFrame } from "./placement.ts";

// A bare Placement applies to all of the app's visible windows.
export type Rule = Placement | { largest: Placement; rest?: Placement };
export type Layout = Partial<Record<App, Rule>>;

const previousFrames = new Map<number, Rect>();

const area = ({ frame }: HSWindow) => (frame ? frame.w * frame.h : 0);

function setFrame(win: HSWindow, target: Rect) {
  const { frame } = win;
  if (!frame) return;
  // Otherwise, re-running a layout would replace the saved frame with the current
  // one, leaving nothing to restore.
  if (sameFrame(frame, target)) return;
  previousFrames.set(win.id, frame);
  win.frame = new HSRect(target.x, target.y, target.w, target.h);
}

function place(win: HSWindow, placement: Placement) {
  const { frame } = win;
  const screen = hs.screen.main();
  if (frame && screen) setFrame(win, resolve(placement, frame, screen.frame));
}

export function apply(layout: Layout) {
  for (const [app, rule] of Object.entries(layout) as [App, Rule][]) {
    const { largest, rest } =
      "largest" in rule ? rule : { largest: rule, rest: rule };
    const [first, ...others] = visibleWindows(app).toSorted(
      (a, b) => area(b) - area(a),
    );
    if (first) place(first, largest);
    if (rest) others.forEach((win) => place(win, rest));
  }
}

export const placeFocused = (placement: Placement) => () => {
  const win = hs.window.focusedWindow();
  if (win) place(win, placement);
};

const screenOf = ({ x, y, w, h }: Rect) =>
  hs.screen
    .all()
    .find((s) => new HSPoint(x + w / 2, y + h / 2).inside(s.fullFrame)) ??
  hs.screen.main();

// A second restore undoes the first.
export function restore() {
  const win = hs.window.focusedWindow();
  const previous = win && previousFrames.get(win.id);
  const screen = previous && screenOf(previous);
  if (screen) setFrame(win, resolve({}, previous, screen.frame));
}
