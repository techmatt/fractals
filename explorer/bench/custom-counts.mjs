// Every number `style.test.mjs` pins about the custom-mode bundle, from the committed
// `custom-modes.json`, in one run: what a rebake or a re-keep next door moves
// (`docs/custom-modes.md` step 8). Without it the counts were found by failing the test
// over and over, one assertion at a time (015).
//
//   node explorer/bench/custom-counts.mjs
//
// Prints the modes in all and by level, the keeps and the buttons offered, the keeps not
// offered, the keeps no setting reaches (the test's `UNREACHED`, every keep), the offered
// ones among them, brass-foam's palette set, and the old names the bundle carries. Reads
// only; writes nothing.

import { readFileSync } from "node:fs";

import { encode } from "../permalink.js";
import { aliasesOf, exampleCustom, levelOf, offeredExamples, palettesOf } from "../style.js";

const bundle = JSON.parse(readFileSync(new URL("../custom-modes.json", import.meta.url), "utf8"));
const id = (mode, index) => `${mode.style}__${index}`;

const levels = {};
for (const mode of bundle.modes) levels[levelOf(mode)] = (levels[levelOf(mode)] ?? 0) + 1;
const keeps = bundle.modes.flatMap((mode) => mode.shown.map((_, index) => id(mode, index)));
const offered = bundle.modes.flatMap((mode) => offeredExamples(mode, encode).map(({ index }) => id(mode, index)));
// Every keep, as `UNREACHED` lists them, and the offered ones, as the offered test holds.
const unreachedAll = bundle.modes.flatMap((mode) =>
  mode.shown.flatMap((shown, index) => (exampleCustom(mode, shown).reached ? [] : [id(mode, index)])),
);
const unreached = bundle.modes.flatMap((mode) =>
  offeredExamples(mode, encode)
    .filter(({ reached }) => !reached)
    .map(({ index }) => id(mode, index)),
);
const brass = bundle.modes.find((mode) => mode.name === "brass-foam");

console.log(`modes      ${bundle.modes.length} (${Object.entries(levels).map(([level, count]) => `${level} ${count}`).join(", ")})`);
console.log(`keeps      ${keeps.length}, offered ${offered.length}`);
console.log(`unoffered  ${JSON.stringify(keeps.filter((each) => !offered.includes(each)))}`);
console.log(`unreached (all keeps) ${JSON.stringify(unreachedAll)}`);
console.log(`unreached (offered)   ${JSON.stringify(unreached)}`);
console.log(`aliases    ${aliasesOf(bundle).size}`);
console.log(`brass-foam ${brass ? JSON.stringify(palettesOf(brass).map((entry) => entry.colormap)) : "absent"}`);
