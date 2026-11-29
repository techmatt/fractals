// Which Examples a rebake owes a redraw, against the bundle before it: every Example of a mode
// whose record moved beyond its `shown` list (stack, knobs, palette set, text) or whose earlier
// keeps moved, and every Example a mode gained; the rest keep the last rebake's reading, as
// long as the sibling's `engine/` and `style-wasm/` did not move between the two pins
// (`git diff --stat <old pin> <new pin> -- engine style-wasm` names no source).
//
//   git show HEAD:explorer/custom-modes.json > <scratch>/before.json   # before the rebake
//   node explorer/bench/custom-changed.mjs <scratch>/before.json [--skip <mode or style>,…] [--requests]
//
// Prints the deleted and new modes, then `draw` (a comma list for every custom bench's
// `--only`) and `reuse`. 028 drew 206 and reused 42 of 248; the showcase's seats took 20 to
// 70 s a side each at one thread, so a whole redraw is hours. Reads only; writes nothing.
//
// `--requests` holds each offered Example's module request instead of its mode's record: the
// place, the stack, the settings, the map and the size, and the knobs' targets, ranges and
// defaults only where a setting is made (a knob's label and line draw nothing). With
// `style.wasm` unchanged, an equal request is the last reading's picture. 036 (wallpapers
// 129's knobs on 41 modes and the levels) named all 291 by the record and 12 by request.

import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import { encode, parse } from "../permalink.js";
import { contractOf, exampleQuery, offeredExamples, requestOf, SUPERSAMPLE } from "../style.js";

const args = process.argv.slice(2);
if (args.length === 0) throw new Error("usage: custom-changed.mjs <before.json> [--skip <mode or style>,…] [--requests]");
const at = args.indexOf("--skip");
const skip = at === -1 ? [] : args[at + 1].split(",");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const beforeBundle = read(args[0]);
const afterBundle = read(new URL("../custom-modes.json", import.meta.url));
const before = new Map(beforeBundle.modes.map((mode) => [mode.style, mode]));
const after = afterBundle.modes;

/** Each offered Example's request as the module draws it, by `<style>__<n>`. */
function requests(bundle) {
  const written = (value) => ({ text: value, value: Number(value) });
  const context = {
    home: () => ({ x: written("0"), y: written("0"), w: written("3") }),
    constants: () => ({ cx: written("0"), cy: written("0") }),
    palettes: new Map([["twilight_shifted", { cyclic: true }]]),
    defaultPalette: "twilight_shifted",
    settled: () => ({}),
    curve: () => null,
    customs: contractOf(bundle),
  };
  const out = new Map();
  for (const mode of bundle.modes) {
    for (const { index, shown } of offeredExamples(mode, encode)) {
      const view = parse(exampleQuery(mode, shown, { palette: "twilight_shifted", encode }), context);
      const stopsOf = () => {
        throw new Error("an example draws its matched map");
      };
      const request = requestOf({ bundle, mode, custom: view.custom, view, maxiter: view.maxiter, stopsOf, width: 640, height: 400, supersample: SUPERSAMPLE });
      const set = Object.keys(request.settings).length > 0;
      const knobs = set ? request.knobs.map(({ name, set: targets, range, default: rest }) => ({ name, targets, range, rest })) : null;
      out.set(`${mode.style}__${index}`, { ...request, knobs });
    }
  }
  return out;
}

const draw = [];
const reuse = [];
if (args.includes("--requests")) {
  const old = requests(beforeBundle);
  for (const [id, request] of requests(afterBundle)) {
    if (skip.some((each) => id.startsWith(`${each}__`) || after.find((mode) => mode.name === each && id.startsWith(`${mode.style}__`)))) continue;
    (old.has(id) && isDeepStrictEqual(old.get(id), request) ? reuse : draw).push(id);
  }
} else {
  for (const mode of after) {
    if (skip.includes(mode.name) || skip.includes(mode.style)) continue;
    const old = before.get(mode.style);
    const rest = (each) => ({ ...each, shown: undefined });
    const kept = old && isDeepStrictEqual(rest(old), rest(mode)) && isDeepStrictEqual(mode.shown.slice(0, old.shown.length), old.shown);
    mode.shown.forEach((_, index) => (kept && index < old.shown.length ? reuse : draw).push(`${mode.style}__${index}`));
  }
}
const now = new Set(after.map((mode) => mode.style));
console.log("deleted", JSON.stringify([...before.values()].filter((mode) => !now.has(mode.style)).map((mode) => mode.name)));
console.log("new    ", JSON.stringify(after.filter((mode) => !before.has(mode.style)).map((mode) => mode.name)));
console.log(`draw    ${draw.length}: ${draw.join(",")}`);
console.log(`reuse   ${reuse.length}: ${reuse.join(",")}`);
