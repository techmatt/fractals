// The pin a custom-mode picture was drawn at, for `custom-compare.py` to hold one side to the
// other: the parity and browser benches stamp each row with the committed bundle's, and
// `custom-natives.mjs` records the sibling's own beside each native.
//
// A pin is `{ commit, trees }`: the wallpapers commit, and git's id of each source tree the
// pictures depend on (`builder/explorer.py`'s `STYLE_SOURCES` and `STYLE_RECORDS`). The
// compare holds the trees, not the commit: a docs commit next door moves the sibling's HEAD
// past the pin without moving a picture.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** What `style.manifest.json`'s `trees` names: every tree a custom picture reads. */
export const TREES = ["style-wasm", "engine", "data/styles", "data/palettes"];

/** The pin out of the two committed manifests (as parsed JSON). */
export function pinOf(engine, style) {
  return { commit: engine.wallpapers_commit ?? null, trees: style.trees ?? {} };
}

/** The committed bundle's pin, read from this checkout. */
export function committedPin() {
  const read = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), "utf8"));
  return pinOf(read("engine.manifest.json"), read("style.manifest.json"));
}

/** The pin a native drawn now would be drawn at: the sibling checkout's HEAD and its trees,
 *  and `dirty`, any of those trees with uncommitted edits (a native from those has no pin). */
export function siblingPin(sibling) {
  const git = (...args) => {
    const done = spawnSync("git", args, { cwd: sibling, encoding: "utf8" });
    if (done.status !== 0) throw new Error(`git ${args.join(" ")} in ${sibling}: ${done.stderr.trim()}`);
    return done.stdout.trim().split("\n");
  };
  const [commit, ...ids] = git("rev-parse", "HEAD", ...TREES.map((tree) => `HEAD:${tree}`));
  const trees = Object.fromEntries(TREES.map((tree, at) => [tree, ids[at]]));
  const dirty = git("status", "--porcelain", "--", ...TREES).filter(Boolean).length > 0;
  return { commit, trees, dirty };
}
