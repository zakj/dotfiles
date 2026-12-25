import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "../placement.ts";

// A second display to the right of the main one, below its menu bar, so that its
// origin isn't at 0 on either axis.
const screen = { x: 2000, y: 30, w: 1600, h: 900 };
const win = { x: 2100, y: 130, w: 500, h: 300 };

test("missing values keep the window where it is", () => {
  assert.deepEqual(resolve({}, win, screen), win);
  assert.deepEqual(resolve({ w: 900, h: 450 }, win, screen), {
    ...win,
    w: 900,
    h: 450,
  });
});

test("right and bottom stretch from a position or push a size", () => {
  assert.deepEqual(
    resolve({ x: 10, right: 10, h: 200, bottom: 0 }, win, screen),
    { x: 2010, y: 730, w: 1580, h: 200 },
  );
  assert.equal(resolve({ right: 0 }, win, screen).x, 3100);
});

test("values up to 1 are fractions of the screen", () => {
  assert.deepEqual(resolve({ x: 1 / 2, w: 1 / 4, y: 0, h: 1 }, win, screen), {
    x: 2800,
    y: 30,
    w: 400,
    h: 900,
  });
  assert.equal(resolve({ y: 1 / 5, bottom: 0 }, win, screen).h, 720);
});

test("center is biased toward the top", () => {
  assert.deepEqual(resolve({ x: "center", y: "center" }, win, screen), {
    ...win,
    x: 2550,
    y: 230,
  });
});

test("windows are kept on the screen", () => {
  assert.deepEqual(
    resolve({ x: "center", y: "center", w: 5000, h: 5000 }, win, screen),
    screen,
  );
  assert.deepEqual(resolve({}, { ...win, x: 0, y: 5000 }, screen), {
    ...win,
    x: 2000,
    y: 630,
  });
});

test("a stretch with no room keeps the window's size", () => {
  const { x, w } = resolve({ x: 1595, right: 10 }, win, screen);
  assert.deepEqual({ x, w }, { x: 3100, w: 500 });
});
