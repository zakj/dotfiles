import {
  type Command,
  interpret,
  isHotkey,
  type Keymap,
  type KeyPress,
  type Step,
} from "./keymap.ts";
import { indicatorContent, infoContent } from "./leaderview.ts";
import { cancelTaps, type Modifier, modifiersIn } from "./modtap.ts";
import { Panel } from "./panel.ts";

const AUTO_INFO_DELAY = 1;

type Session = { path: Step[]; infoTimer: HSTimer };

export class LeaderKey {
  readonly #hotkey: KeyPress;
  readonly #keymap: Keymap;
  readonly #indicator = new Panel();
  readonly #info = new Panel();
  readonly #backdrop = hs.canvas
    .create({ x: 0, y: 0, w: 0, h: 0 })
    .level("screenSaver")
    .clickActivating(false)
    .canvasMouseEvents(true, false, false, false)
    .mouseCallback(() => this.#exit());
  readonly #keyTap = hs.eventtap.addWatcher(
    [hs.eventtap.eventTypes.keyDown],
    (event) => this.#onKeyDown(event),
  );
  #session: Session | null = null;

  constructor(mods: Modifier[], key: string, keymap: Keymap) {
    this.#hotkey = { mods, key };
    this.#keymap = keymap;
    hs.hotkey.bind(mods, key, () => this.toggle());
  }

  toggle() {
    if (this.#session) this.#exit();
    else this.#enter();
  }

  #enter() {
    const screen = hs.screen.main();
    if (!screen) return;
    const infoTimer = hs.timer.doAfter(AUTO_INFO_DELAY, () => this.#showInfo());
    this.#session = { path: [], infoTimer };
    this.#keyTap?.start();
    this.#backdrop.setFrame(screen.frame).show();

    this.#indicator.setContent(indicatorContent([]));
    const { x, y, w, h } = screen.fullFrame;
    const { frame } = this.#indicator;
    this.#indicator.moveTo({
      x: Math.round(x + (w - frame.w) / 2),
      y: Math.round(y + h * 0.4 - frame.h / 2),
    });
    this.#indicator.show();
  }

  #exit() {
    this.#session?.infoTimer.stop();
    this.#session = null;
    this.#keyTap?.stop();
    this.#backdrop.hide();
    this.#indicator.hide();
    this.#info.hide();
  }

  #navigate(session: Session, path: Step[]) {
    session.path = path;
    this.#indicator.setContent(indicatorContent(path));
    if (this.#info.visible) this.#showInfo();
  }

  #showInfo() {
    if (!this.#session) return;
    const { path } = this.#session;
    const content = infoContent(path, this.#keymapAt(path));
    this.#info.setContent(content, { x: 16, y: 16 });
    if (this.#info.visible) return;
    const { x, y, w } = this.#indicator.frame;
    this.#info.moveTo({ x: x + w + 16, y });
    this.#info.show();
  }

  #keymapAt(path: Step[]) {
    return path.at(-1)?.group.children ?? this.#keymap;
  }

  #onKeyDown({ keyCode, flags }: HSEventTapEvent) {
    const session = this.#session;
    if (!session) return hs.eventtap.emit;
    session.infoTimer.stop();
    // Keys consumed here never reach modtap's own watcher, so without this, a
    // quick cmd+key would also count as a tap of cmd.
    cancelTaps();

    const press: KeyPress = {
      key: hs.keycodes.names[keyCode],
      mods: modifiersIn(flags),
    };
    // Nor do they reach the hotkey bound in the constructor, so pressing it again
    // has to be recognized here to close.
    if (isHotkey(press, this.#hotkey)) this.#exit();
    else this.#perform(session, interpret(press, this.#keymapAt(session.path)));
    return hs.eventtap.consume;
  }

  #perform(session: Session, command: Command) {
    switch (command.type) {
      case "exit":
        this.#exit();
        break;
      case "back":
        this.#navigate(session, session.path.slice(0, -1));
        break;
      case "enter":
        this.#navigate(session, [...session.path, command.step]);
        break;
      case "toggleInfo":
        if (this.#info.visible) this.#info.hide();
        else this.#showInfo();
        break;
      case "invalid":
        this.#indicator.shake();
        this.#showInfo();
        break;
      case "run":
        // Deferred until the key tap's callback returns, so that a slow action
        // doesn't stall input, and keys posted by an action that exits aren't
        // captured.
        hs.timer.doAfter(0, command.action.run);
        if (command.exit) this.#exit();
        break;
      case "ignore":
        break;
    }
  }
}
