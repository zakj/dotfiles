import { toast } from "./toast.ts";

const REPO = `${hs.fs.homeDirectory()}/etc`;
const MISE = `${hs.fs.homeDirectory()}/.local/bin/mise`;

// Path watchers report changes up to a second late.
const WATCH_LATENCY = 1.1;

async function build() {
  try {
    await hs.task.runAsync(MISE, ["-C", REPO, "run", "hammerspoon"]);
    return true;
  } catch (error) {
    const { stdout = "", message } = error as Error & { stdout?: string };
    console.error(stdout || message);
    // tsc prints "error TS"; node's test runner starts failures with "✖".
    const firstError = stdout.split("\n").find((l) => /error TS|^✖/.test(l));
    toast(firstError ?? "Could not build the Hammerspoon config", 10);
    return false;
  }
}

const sleep = (seconds: number) =>
  new Promise<void>((resolve) => {
    hs.timer.doAfter(seconds, resolve);
  });

let building = false;
let changed = false;

async function rebuild() {
  changed = true;
  if (building) return;
  building = true;
  let succeeded: boolean;
  do {
    changed = false;
    succeeded = await build();
    // Reloading stops the watcher, so a change it hasn't reported yet would be
    // missed.
    await sleep(WATCH_LATENCY);
  } while (changed);
  building = false;
  if (succeeded) hs.reload();
}

export const watchSource = () =>
  hs.fs.createPathWatcher(`${REPO}/hammerspoon2`).setCallback(rebuild).start();
