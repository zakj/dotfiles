export type Rect = { x: number; y: number; w: number; h: number };

// Missing values come from the window's current frame. `x`, `y`, `w`, and `h` up
// to 1 are fractions of the screen, but `right` and `bottom` are always points.
// Vertically, "center" is biased toward the top.
export type Placement = Horizontal & Vertical;

type Horizontal =
  | { x?: number | "center"; w?: number; right?: never }
  | { x?: number; w?: never; right: number }
  | { x?: never; w?: number; right: number };

type Vertical =
  | { y?: number | "center"; h?: number; bottom?: never }
  | { y?: number; h?: never; bottom: number }
  | { y?: never; h?: number; bottom: number };

type Span = { start: number; size: number };
type SpanPlacement = { start?: number | "center"; size?: number; end?: number };

const fromFraction = (n: number, length: number) =>
  n > 0 && n <= 1 ? n * length : n;

function resolveSpan(
  { start, size, end }: SpanPlacement,
  current: Span,
  length: number,
  centerBias: number,
): Span {
  const from =
    typeof start === "number" ? fromFraction(start, length) : undefined;
  const stretch =
    from !== undefined && end !== undefined ? length - end - from : 0;
  const wanted = size === undefined ? current.size : fromFraction(size, length);
  const newSize = Math.min(stretch > 0 ? stretch : wanted, length);

  const room = length - newSize;
  const fallback = end === undefined ? current.start : room - end;
  const newStart = start === "center" ? room * centerBias : (from ?? fallback);
  return { start: Math.max(0, Math.min(newStart, room)), size: newSize };
}

// `win`, `screen`, and the result are in absolute coordinates, and the result
// always fits on the screen.
export function resolve(placement: Placement, win: Rect, screen: Rect): Rect {
  const { x, y, w, h, right, bottom } = placement;
  const horizontal = resolveSpan(
    { start: x, size: w, end: right },
    { start: win.x - screen.x, size: win.w },
    screen.w,
    1 / 2,
  );
  const vertical = resolveSpan(
    { start: y, size: h, end: bottom },
    { start: win.y - screen.y, size: win.h },
    screen.h,
    1 / 3,
  );
  return {
    x: screen.x + horizontal.start,
    y: screen.y + vertical.start,
    w: horizontal.size,
    h: vertical.size,
  };
}

// Placements can be fractional, but windows land on whole points.
export const sameFrame = (a: Rect, b: Rect) =>
  (["x", "y", "w", "h"] as const).every((k) => Math.abs(a[k] - b[k]) <= 1);
