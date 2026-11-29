// The served explorer: the mode menu's three Custom sub-groups in order, each listing its
// level's modes by rank, and every knob of the named modes drawn at both ends of its range
// at the mode's first Example: the low end by the link, the high end typed into the knob's
// own box (the reader's path). What a rebake moving the levels or the knobs owes (036).
//
//   node explorer/bench/custom-knobs.mjs <base url> <out.jsonl> [--only <mode>,…] [--menu]
//                                        [--workers <n>]
//
// A row per draw: mode, knob, value, the render state reached, seconds, the canvas's
// luminance spread (a flat picture is a miss), a hash (`differs`: the two ends drew two
// pictures), console errors, and the link's knobs; `--menu` adds a row per sub-group (its
// modes against `rankedOf`), one for the Mode select's entries, and one per merged mode's
// old site name. A knob already drawn at both ends in the out file is skipped, so a run
// picks up where one stopped and runs side by side split by `--only`, each its own file.
// 036 drew all 257 knobs of the 53 modes at 332x208 (headless Chrome's clamp) in about 40
// minutes, three of these at two workers each.
import { appendFileSync, existsSync, readFileSync } from "node:fs";

import { open, sleep } from "./cdp.mjs";
import { encode } from "../permalink.js";
import { LEVELS, exampleQuery, knobRest, levelOf, offeredExamples, paletteOf, rankedOf } from "../style.js";

const args = process.argv.slice(2);
const [base, outFile] = args;
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at === -1 ? fallback : args[at + 1];
};
const only = option("--only", null)?.split(",") ?? null;
const menu = args.includes("--menu");
const workers = Number(option("--workers", "3"));
const bundle = JSON.parse(readFileSync(new URL("../custom-modes.json", import.meta.url), "utf8"));
const write = (row) => appendFileSync(outFile, `${JSON.stringify(row)}\n`);

const browser = await open({ width: 640, height: 480 });
let errors = [];
browser.on((message) => {
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails?.exception?.description);
  if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
  }
});
await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: `globalThis.__customWorkers = ${workers};` });

const state = `document.getElementById("render-state").dataset.state`;
const settled = `["final", "stopped"].includes(${state})`;
const set = (selector, value) =>
  browser.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.value = ${JSON.stringify(String(value))};
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.value;
  })()`);
/** The canvas's luminance spread and a hash of a subsample. */
const look = () =>
  browser.evaluate(`(async () => {
    const canvas = document.getElementById("canvas");
    const off = new OffscreenCanvas(canvas.width, canvas.height);
    const g = off.getContext("2d");
    g.drawImage(canvas, 0, 0);
    const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0, sum = 0, sq = 0, hash = 2166136261;
    for (let i = 0; i < data.length; i += 4 * 7) {
      const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      n++; sum += y; sq += y * y;
      hash = Math.imul(hash ^ (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16)), 16777619) >>> 0;
    }
    const mean = sum / n;
    return { size: [canvas.width, canvas.height], mean: +mean.toFixed(1), spread: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(1), hash: hash.toString(16) };
  })()`);
const knobsOfLink = () => browser.evaluate(`new URLSearchParams(location.search).get("knobs")`);

async function waitDrawn(within = 300000) {
  const started = performance.now();
  const ok = await browser.until(settled, { within, every: 200 });
  return { reached: ok ? await browser.evaluate(state) : "timeout", seconds: +((performance.now() - started) / 1000).toFixed(1) };
}

async function navigate(query) {
  await browser.send("Page.navigate", { url: `${base}/explorer/?${query}` });
  await browser.until(`document.getElementById("custom-knobs") && document.querySelector("#custom-examples button") !== null`, { within: 90000 });
  return waitDrawn();
}

if (menu) {
  const first = bundle.modes[0];
  await navigate(`v=4&custom=${encode(first.name)}`);
  const entries = await browser.evaluate(`[...document.getElementById("mode").options].map((o) => [o.value, o.textContent])`);
  const customs = entries.filter(([value]) => value.startsWith("custom"));
  const lists = {};
  for (const { option: value, level } of LEVELS) {
    await set("#mode", value);
    await browser.until(`document.getElementById("mode").value === ${JSON.stringify(value)} && [...document.getElementById("custom-mode").options].length > 0`, { within: 30000 });
    await sleep(500);
    lists[level] = await browser.evaluate(`[...document.getElementById("custom-mode").options].map((o) => o.value)`);
    const wanted = rankedOf(bundle, level).map((mode) => mode.name);
    write({
      menu: level,
      ok: JSON.stringify(lists[level]) === JSON.stringify(wanted),
      opened: await browser.evaluate(`new URLSearchParams(location.search).get("custom")`),
      best: wanted[0],
      listed: lists[level],
    });
    await waitDrawn();
  }
  write({
    menu: "entries",
    ok: JSON.stringify(customs.map(([, label]) => label)) === JSON.stringify(LEVELS.map(({ label }) => label)) && entries.slice(-3).every(([value]) => value.startsWith("custom-")),
    entries: customs,
    last: entries.slice(-3),
  });
  // An old site name opens the merged mode.
  for (const [old, into] of [
    ["dew-bloom-log", "dew-bloom"],
    ["chrome-whorl-log", "chrome-whorl"],
  ]) {
    errors = [];
    const drawn = await navigate(`v=4&custom=${old}`);
    await sleep(600);
    const now = await browser.evaluate(`new URLSearchParams(location.search).get("custom")`);
    const menuShows = await browser.evaluate(`[document.getElementById("mode").selectedOptions[0]?.textContent, document.getElementById("custom-mode").value]`);
    write({ alias: old, ok: now === into && menuShows[1] === into && drawn.reached === "final", custom: now, menu: menuShows, ...drawn, errors });
  }
}

// Knobs already drawn at both ends in the out file are skipped.
const drawnBefore = new Map();
if (existsSync(outFile)) {
  for (const line of readFileSync(outFile, "utf8").split(/\r?\n/).filter(Boolean)) {
    const row = JSON.parse(line);
    if (row.knob) drawnBefore.set(`${row.mode}|${row.knob}`, (drawnBefore.get(`${row.mode}|${row.knob}`) ?? 0) + 1);
  }
}
for (const mode of bundle.modes) {
  if (only && !only.includes(mode.name)) continue;
  const [example] = offeredExamples(mode, encode);
  const baseQuery = exampleQuery(mode, example.shown, { palette: "twilight_shifted", encode });
  const entry = paletteOf(mode, example.custom);
  for (const knob of mode.knobs) {
    if ((drawnBefore.get(`${mode.name}|${knob.name}`) ?? 0) >= 2) continue;
    const [low, high] = knob.range;
    const rest = knobRest(mode, entry, knob);
    // At the low end by the link, then the high end by the knob's box, as a reader types it.
    const params = new URLSearchParams(baseQuery);
    const settings = Object.fromEntries((params.get("knobs") ?? "").split(",").filter(Boolean).map((pair) => pair.split(":")));
    settings[knob.name] = String(low);
    params.set("knobs", mode.knobs.filter((k) => k.name in settings).map((k) => `${k.name}:${settings[k.name]}`).join(","));
    errors = [];
    const lowDrawn = await navigate(params.toString().replaceAll("%3A", ":").replaceAll("%2C", ","));
    await sleep(400);
    const lowLook = await look();
    const lowLink = await knobsOfLink();
    const disabled = await browser.evaluate(`document.getElementById("knob-${knob.name}")?.disabled ?? null`);
    write({ mode: mode.name, level: levelOf(mode), knob: knob.name, value: low, rest, ...lowDrawn, ...lowLook, link: lowLink, disabled, errors });
    errors = [];
    await browser.evaluate(`document.getElementById("render-state").dataset.state = "probe"`);
    await set(`#knob-${knob.name}`, high);
    const moved = await browser.until(`${state} !== "probe"`, { within: 8000, every: 100 });
    const highDrawn = moved ? await waitDrawn() : { reached: "no redraw", seconds: 0 };
    await sleep(400);
    const highLook = await look();
    const highLink = await knobsOfLink();
    write({ mode: mode.name, level: levelOf(mode), knob: knob.name, value: high, rest, ...highDrawn, ...highLook, link: highLink, disabled, errors, differs: highLook.hash !== lowLook.hash });
  }
}
await browser.close();
console.log("KNOB-BROWSER-DONE");
process.exit(0);
