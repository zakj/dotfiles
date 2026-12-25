import type { Rect } from "./placement.ts";

type Point = { x: number; y: number };

// Positioned relative to the top left of the content area.
export type Element = Circle | Box;
type Circle = Omit<HSCanvasElement, "type" | "center" | "radius"> & {
  type: "circle";
  center: Point;
  radius: number;
};
type Box = Omit<HSCanvasElement, "type" | "frame"> & {
  type: "rectangle" | "text";
  frame: Rect;
};

type Curve = [number, number, number, number];

// Approximates smootherstep: https://en.wikipedia.org/wiki/Smoothstep
const SMOOTH: Curve = [0.45, -0.05, 0.55, 1.05];

// Three damped swings, eased so that they join up into a sine wave.
const SINE_OUT: Curve = [0.61, 1, 0.88, 1];
const SINE_IN_OUT: Curve = [0.37, 0, 0.63, 1];
const SINE_IN: Curve = [0.12, 0, 0.39, 0];
const SHAKE = [
  { dx: 20 / 3, duration: 0.05, curve: SINE_OUT },
  { dx: -8, duration: 0.1, curve: SINE_IN_OUT },
  { dx: 16 / 3, duration: 0.1, curve: SINE_IN_OUT },
  { dx: -16 / 3, duration: 0.1, curve: SINE_IN_OUT },
  { dx: 8 / 3, duration: 0.1, curve: SINE_IN_OUT },
  { dx: -8 / 3, duration: 0.1, curve: SINE_IN_OUT },
  { dx: 0, duration: 0.05, curve: SINE_IN },
];

const SHADOW = { blurRadius: 10, offset: { x: 0, y: 5 }, color: { white: 0 } };
// Room around the panel to avoid clipping its shadow.
const INSET = {
  x: SHADOW.blurRadius - SHADOW.offset.x,
  y: SHADOW.blurRadius - SHADOW.offset.y,
};
const CORNER_RADIUS = 12;

const measurer = hs.canvas.create({ x: 0, y: 0, w: 0, h: 0 });

export type TextStyle = Pick<
  HSCanvasElement,
  "textSize" | "textWeight" | "textColor"
>;

export function textElement(
  text: string,
  style: TextStyle,
  at: Point = { x: 0, y: 0 },
): Box {
  // minimumTextSize only returns the `{}` in its type for invalid arguments.
  const { w, h } = measurer.minimumTextSize(style, text) as {
    w: number;
    h: number;
  };
  // Rounded to whole points so that centered text stays on the pixel grid.
  const size = { w: Math.ceil(w), h: Math.ceil(h) };
  return { type: "text", text, ...style, frame: { ...at, ...size } };
}

export const centerIn = (area: Rect, el: Box): Box => ({
  ...el,
  frame: {
    ...el.frame,
    x: area.x + (area.w - el.frame.w) / 2,
    y: area.y + (area.h - el.frame.h) / 2,
  },
});

const translate = <T extends Point>(point: T, by: Point): T => ({
  ...point,
  x: point.x + by.x,
  y: point.y + by.y,
});

const bottomRight = (el: Element): Point =>
  el.type === "circle"
    ? translate(el.center, { x: el.radius, y: el.radius })
    : { x: el.frame.x + el.frame.w, y: el.frame.y + el.frame.h };

export class Panel {
  readonly #canvas = hs.canvas
    .create({ x: 0, y: 0, w: 0, h: 0 })
    .level("screenSaver")
    .clickActivating(false);
  #frame: Rect = { x: 0, y: 0, w: 0, h: 0 };
  #visible = false;

  constructor(onClick?: () => void) {
    if (onClick) this.#canvas.mouseCallback(onClick);
  }

  // Where the panel comes to rest, excluding its shadow; it may still be moving
  // there.
  get frame(): Rect {
    return this.#frame;
  }

  get visible() {
    return this.#visible;
  }

  setContent(elements: Element[], padding: Point = { x: 0, y: 0 }) {
    const corners = elements.map(bottomRight);
    const w = Math.max(...corners.map((c) => c.x)) + padding.x * 2;
    const h = Math.max(...corners.map((c) => c.y)) + padding.y * 2;
    const by = translate(INSET, padding);

    this.#canvas.replaceElements([
      // A stroke would blend with the fill underneath it, so the border is the
      // edge of this box, showing around the slightly smaller one drawn over it.
      {
        type: "rectangle",
        action: "fill",
        fillColor: { white: 0, alpha: 0.15 },
        roundedRectRadii: CORNER_RADIUS,
        withShadow: true,
        shadow: SHADOW,
        frame: { ...INSET, w, h },
      },
      {
        type: "rectangle",
        action: "fill",
        fillColor: { white: 0.9, alpha: 0.95 },
        roundedRectRadii: CORNER_RADIUS - 1,
        trackMouseDown: true,
        frame: { x: INSET.x + 1, y: INSET.y + 1, w: w - 2, h: h - 2 },
      },
      ...elements.map((el) =>
        el.type === "circle"
          ? { ...el, center: translate(el.center, by) }
          : { ...el, frame: translate(el.frame, by) },
      ),
    ]);

    // Resizing would cut short any animation of the panel's position.
    if (w === this.#frame.w && h === this.#frame.h) return;
    this.#frame = { ...this.#frame, w, h };
    const { blurRadius } = SHADOW;
    this.#canvas.setSize({ w: w + blurRadius * 2, h: h + blurRadius * 2 });
    this.#offset(0, 0);
  }

  moveTo({ x, y }: Point) {
    if (x === this.#frame.x && y === this.#frame.y) return;
    this.#frame = { ...this.#frame, x, y };
    if (this.#visible) this.#animate(0.2, () => this.#offset(0, 0));
    else this.#offset(0, 0);
  }

  show() {
    if (this.#visible) return;
    this.#visible = true;
    // The canvas is still showing while hide() animates it out. Resetting it then
    // would make it jump instead of coming back from wherever it got to.
    if (!this.#canvas.isShowing()) {
      this.#canvas.setAlpha(0);
      this.#offset(0, 10);
      this.#canvas.show();
    }
    this.#animate(0.15, () => {
      this.#canvas.setAlpha(1);
      this.#offset(0, 0);
    });
  }

  async hide() {
    if (!this.#visible) return;
    this.#visible = false;
    const finished = await this.#animate(0.12, () => {
      this.#canvas.setAlpha(0);
      this.#offset(0, 8);
    });
    if (finished && !this.#visible) this.#canvas.hide();
  }

  async destroy() {
    await this.hide();
    this.#canvas.destroy();
  }

  async shake() {
    for (const { dx, duration, curve } of SHAKE) {
      const finished = await this.#animate(
        duration,
        () => this.#offset(dx, 0),
        curve,
      );
      if (!finished || !this.#visible) return;
    }
  }

  #animate(duration: number, changes: () => void, curve = SMOOTH) {
    return hs.canvas.animate({ duration, curve }, changes);
  }

  #offset(dx: number, dy: number) {
    this.#canvas.setTopLeft({
      x: this.#frame.x - INSET.x + dx,
      y: this.#frame.y - INSET.y + dy,
    });
  }
}
