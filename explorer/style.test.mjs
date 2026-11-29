// The custom render modes, Custom: Great, Good, and Okay, without a browser: what a link says, what an
// example location opens with, and what a view becomes as `style.wasm`'s request.
//
// The pictures themselves are held elsewhere, because they take minutes: `bench/
// custom-parity.mjs` (Node) and `bench/custom-browser.mjs` (the served page) draw every
// example, and `bench/custom-compare.py` holds them to the pipeline's bytes.
//
// Two halves. **The live bundle** (`custom-modes.json`) is read by name only for its counts
// and its shape: what `bench/custom-counts.mjs` prints, and loops over every mode. **The link
// and request mechanics** (parse, emit, refusals, knob rounding, palette entries, aliases)
// run on `FIXTURE`, synthetic modes kept here, so a mode deleted or re-tuned next door moves
// only the counts (030's audit: a deletion broke a dozen unrelated cases).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { canonicalize, emit, encode, parse, PermalinkError } from "./permalink.js";
import {
  aliasesOf,
  constantsOf,
  contractOf,
  exampleAt,
  exampleCustom,
  freshCustom,
  knobRest,
  turned,
  exampleQuery,
  familyOf,
  INTEGER_MEMBERS,
  MAX_CUSTOM_SAMPLES,
  PASS_MEMORY,
  BYTES_PER_SAMPLE,
  WORKER_MEMORY,
  workersFor,
  libraryColormap,
  modesOf,
  offeredExamples,
  palettesOf,
  placeOf,
  poolSize,
  requestOf,
  roundEven,
  stackOf,
  levelOf,
  rankedOf,
  tilesOf,
  LEVELS,
  withValues,
} from "./style.js";

const bundle = JSON.parse(readFileSync(new URL("./custom-modes.json", import.meta.url), "utf8"));
const modes = modesOf(bundle);

const written = (text) => ({ text, value: Number(text) });
const CONTEXT = {
  home: () => ({ x: written("-0.77"), y: written("0"), w: written("4.4") }),
  constants: () => ({ cx: written("0"), cy: written("0") }),
  palettes: new Map([
    ["twilight_shifted", { cyclic: true }],
    ["Blues", { cyclic: false }],
  ]),
  defaultPalette: "twilight_shifted",
  settled: () => ({}),
  curve: () => null,
  customs: contractOf(bundle),
};

// ---------------------------------------------------------------- the fixture

/** A map as the bundle carries one, two stops. */
const map = (name, kind = "cyclic") => ({ schema: 1, name, kind, stops: [[0, [0, 0, 0]], [1, [255, 255, 255]]] });
/** A place as the bundle's `shown[].location` spells one, decimals as strings. */
const place = (family, [re, im, width], maxiter, extra = {}) => ({
  schema: 1,
  name: "test-place",
  family,
  viewport: { center_re: re, center_im: im, width },
  maxiter,
  ...extra,
});
const knob = (name, initial, range, set) => ({ name, label: name, what: `the ${name}`, default: initial, range, set });

const LOBES_STACK = {
  name: "test_lobes",
  interior: { rgb: "#1b3260" },
  tone: { median: 0.374, p10: 0.212 },
  layers: [
    { kind: "glow", light: { azimuth: 135, specular: 0.9 }, opacity: 1.0 },
    { kind: "web", web: { width: 0.2 }, light: { azimuth: 135 }, opacity: 1.0 },
    { kind: "sparkle", opacity: 0.3 },
  ],
  stir: [{ steps: 3 }],
};
const { tone: _lobesTone, ...LOBES_UNTONED } = LOBES_STACK;
const FOAM_STACK = {
  name: "test_foam",
  tone: { median: 0.3, p10: 0.1 },
  layers: [
    { kind: "bubble", rays: 0.3, opacity: 1.0 },
    { kind: "glow", opacity: 0.8 },
  ],
};
const TUNNEL_STACK = {
  name: "test_tunnel",
  tone: { median: 0.3, p10: 0.1 },
  layers: [
    { kind: "glow", opacity: 1.0 },
    { kind: "arch", opacity: 0.4 },
  ],
  projection: { log_polar: { turns: 5, center: [0.36, 0.45] } },
};

/**
 * Synthetic modes, shaped as the bundle's (held by the first test below), each standing for
 * what the mechanics need and no published mode is guaranteed to keep:
 *
 * - `test-lobes` (great, second): a `*` knob path, a fractional knob with a range to refuse, a
 *   whole-number knob (`stir_length`, a stir's `steps`), and a two-target knob with a floor
 *   (`brightness`, as veil-drift's, wallpapers 116); its second keep was drawn without the
 *   tone pass, so it opens with Auto tone off.
 * - `test-foam` (great, first): a palette set of five, one entry tuning a knob's member away from
 *   its default (as brass-foam's greenhorn, 022_bug_hunt) and one named with a space.
 * - `test-tunnel` (okay): a log-polar projection, a place with projection members, and a
 *   whole-number knob kept at three turns.
 * - `test-feather` (good): a Phoenix place naming no constants, no knobs, no palette set.
 */
const FIXTURE = {
  schema: 1,
  colormaps: Object.fromEntries(
    ["test_lobes", "test_foam", "test_magma", "Test Vellum", "test_copper", "test_green", "test_tunnel", "test_feather"].map((name) => [name, map(name)]),
  ),
  modes: [
    {
      name: "test-lobes",
      style: "test_lobes",
      level: "great",
      rank: 2,
      palette: "test_lobes",
      palettes: [{ colormap: "test_lobes", values: {} }],
      aliases: [],
      variant: "current",
      what: "test lobes",
      knobs: [
        knob("light_angle", 135.0, [45.0, 225.0], ["/layers/*/light/azimuth"]),
        knob("gloss", 0.9, [0.4, 1.0], ["/layers/0/light/specular"]),
        knob("sparkle", 0.3, [0.0, 1.0], ["/layers/2/opacity"]),
        knob("web_width", 0.2, [0.05, 0.5], ["/layers/1/web/width"]),
        knob("brightness", 0.374, [0.098, 0.582], ["/tone/median", { path: "/tone/p10", scale: 1.0, offset: -0.162, min: 0.0 }]),
        knob("stir_length", 3, [3, 4], ["/stir/0/steps"]),
      ],
      stack: LOBES_STACK,
      shown: [
        {
          keep: "test/lobes_0",
          caption: "test lobes at a six-fold Julia set",
          location: place({ c: ["0.69", "-0.66"], degree: 6, kind: "julia" }, ["-0.15", "0.41", "0.0003"], 19838),
          colormap: "test_lobes",
          stack: LOBES_STACK,
        },
        {
          keep: "test/lobes_1",
          caption: "test lobes untoned",
          location: place({ kind: "multibrot", degree: 3 }, ["0.1", "0.2", "0.01"], 4000),
          colormap: "test_lobes",
          stack: LOBES_UNTONED,
        },
      ],
    },
    {
      name: "test-foam",
      style: "test_foam",
      level: "great",
      rank: 1,
      palette: "test_foam",
      palettes: [
        { colormap: "test_foam", values: {} },
        { colormap: "test_magma", values: {} },
        { colormap: "Test Vellum", values: {} },
        { colormap: "test_copper", values: {} },
        { colormap: "test_green", values: { "/layers/0/rays": 0.5, "/tone/median": 0.35 } },
      ],
      aliases: [],
      variant: "current",
      what: "test foam",
      knobs: [knob("star_rays", 0.3, [0.0, 1.0], ["/layers/0/rays"])],
      stack: FOAM_STACK,
      shown: [
        {
          keep: "test/foam_0",
          caption: "test foam",
          location: place({ kind: "mandelbrot" }, ["-0.75", "0.1", "0.002"], 3000),
          colormap: "test_foam",
          stack: FOAM_STACK,
        },
      ],
    },
    {
      name: "test-tunnel",
      style: "test_tunnel",
      level: "okay",
      rank: 1,
      palette: "test_tunnel",
      aliases: [],
      variant: "current",
      what: "test tunnel",
      knobs: [
        knob("turns", 5.0, [3.0, 6.0], ["/projection/log_polar/turns"]),
        knob("arch_glow", 0.4, [0.3, 0.9], ["/layers/1/opacity"]),
      ],
      stack: TUNNEL_STACK,
      shown: [
        {
          keep: "test/tunnel_0",
          caption: "test tunnel at three turns",
          location: place({ kind: "mandelbrot" }, ["-0.74", "0.18", "0.004"], 5000, {
            projection: { log_polar: { twist: -0.23153, ring: 5.0 } },
          }),
          colormap: "test_tunnel",
          stack: { ...TUNNEL_STACK, projection: { log_polar: { turns: 3, center: [0.36, 0.45] } } },
        },
      ],
    },
    {
      name: "test-feather",
      style: "test_feather",
      level: "good",
      rank: 1,
      palette: "test_feather",
      aliases: [],
      variant: "current",
      what: "test feather",
      knobs: [],
      stack: { name: "test_feather", tone: { median: 0.3, p10: 0.1 }, layers: [{ kind: "glow", opacity: 1.0 }] },
      shown: [
        {
          keep: "test/feather_0",
          caption: "test feather on the classic Phoenix set",
          location: place({ kind: "phoenix" }, ["-0.1", "-0.04", "1.32"], 5419),
          colormap: "test_feather",
          stack: { name: "test_feather", tone: { median: 0.3, p10: 0.1 }, layers: [{ kind: "glow", opacity: 1.0 }] },
        },
      ],
    },
  ],
};
const FIXTURES = modesOf(FIXTURE);
const LOBES = FIXTURES.get("test-lobes");
const FOAM = FIXTURES.get("test-foam");
const TUNNEL = FIXTURES.get("test-tunnel");
const FEATHER = FIXTURES.get("test-feather");
const FIXED = { ...CONTEXT, customs: contractOf(FIXTURE) };

// ---------------------------------------------------------------- the live bundle: counts and shape

/** Each example as `[mode, shown, id]`, numbered as `style wasm-parity` numbers them. */
const EXAMPLES = bundle.modes.flatMap((mode) => mode.shown.map((shown, index) => [mode, shown, `${mode.style}__${index}`]));

/** The keeps no setting of the published mode reaches (item 003, ruling C): drawn with a
 *  stack whose tone or layers are not the published one's. Since wallpapers 050, the lab
 *  tier's round-one drafts and keeps from earlier rounds, and one curated keep
 *  (satin-spiral's second, `glossy_spirals__1`). Since 054, scaled-folds' keep, whose sixth
 *  layer was off (opacity 0) where the published one draws it at 0.9. Since 4c1501e (056 to
 *  067), eleven lab keeps drawn with a round's variant of the stack (tri-mosaic's post
 *  pass, stirred-ink's stir, the stroke widths and tilts, frost-stipple's, grain-fans' and
 *  draped-folds' named variants), or before gilded-leaves' bubble fade. Since a98ff12 (072
 *  to 074), glass-orbs' (its `no_ripples` variant, the ripple glow off). Light-shafts'
 *  (its published stack moved to round two's `subtler` default, 083) is reached again
 *  since 7c62551 shows the round-two `ls2_subtler` keep; feather-plumes' new card
 *  (`fp2_stack_2d84_tempest`) is still not the published stack. Since 232db92 (085, 087)
 *  two more are reached: cauliflower-scales' card is a keep of its published stack, and
 *  chrome-whorl's published `rings` is its kept 0.6. Marbled-pour's card (kept at 10 paper
 *  sheets, 4569f4e) and veil-shards' (its `f_broad` keep, 078b600) were unreached until
 *  7074d32 (094) moved both published stacks to their kept readings. Since ef6bd46 (107)
 *  five fewer, with their modes deleted (ember-rose, teal-nebula, mercury-tubes,
 *  gilded-leaves, glass-orbs); every showcase keep 107 added is a keep of its published
 *  stack. Since 5652962 (111) six fewer: cube-facets' five are reached again, `asRead`
 *  filling a post stage's `opacity` as its `facets` knob spells it (they were unreached
 *  since 436184b, 108), and satin-spiral's second (`glossy_spirals__1`) by `withoutDropped`,
 *  its entry's layer at opacity 0 left out of the keep. Since 5fb81c5 (129) five reached by
 *  the knobs every mode now publishes (frost-stipple's, grain-fans', draped-folds' two and
 *  starburst-veils'), and four more unreached: the merged `_log` Examples (dew-bloom's
 *  last three, chrome-whorl's third), whose `transform: log` no numeric knob reaches.
 *  `bench/custom-counts.mjs` prints this list as `unreached (all keeps)`. */
const UNREACHED = [
  "flame_wisp_spark__0",
  "banded_lines__1",
  "scaled_folds__0",
  "tri_mosaic__1",
  "tri_mosaic__2",
  "paper_layers__1",
  "feather_plumes__0",
  "storm_clouds__0",
  "flame_wisp_amber__0",
  "stirred_ink__2",
  "hairline_rays__0",
  "dew_bloom__8",
  "dew_bloom__9",
  "dew_bloom__10",
  "teal_filaments__1",
  "star_eye__2",
  "flame_veil_chalk__2",
  "chrome_whorl__2",
];

test("the bundle is the 53 published modes in three levels, each with an example", () => {
  assert.equal(bundle.schema, 1);
  assert.equal(bundle.modes.length, 53);
  const levels = bundle.modes.map((mode) => mode.level);
  assert.deepEqual(
    LEVELS.map(({ level }) => levels.filter((each) => each === level).length),
    [15, 22, 16],
  );
  // Best first (the sibling's `bundle()`): by level, then the ranks 1..n of each.
  assert.deepEqual(levels, [...levels].sort((a, b) => LEVELS.findIndex((x) => x.level === a) - LEVELS.findIndex((x) => x.level === b)));
  for (const { level } of LEVELS) {
    const ranks = bundle.modes.filter((mode) => mode.level === level).map((mode) => mode.rank);
    assert.deepEqual(ranks, ranks.map((_, at) => at + 1), level);
  }
  for (const mode of bundle.modes) {
    assert.ok(mode.shown.length > 0, mode.name);
    // Every mode carries three to five knobs (Matt's ruling, the catalog's `KNOBS`, 129).
    assert.ok(mode.knobs.length >= 3 && mode.knobs.length <= 5, mode.name);
    assert.ok(bundle.colormaps[mode.palette], `${mode.name}'s map is carried`);
    for (const knob of mode.knobs) {
      assert.ok(knob.range[0] <= knob.default && knob.default <= knob.range[1], `${mode.name} ${knob.name}`);
      assert.ok(knob.label && knob.what, `${mode.name} ${knob.name} is labelled`);
    }
  }
  // The fixture stands for the bundle only while it is shaped as the bundle: a member the
  // bundle stops writing is one the fixture should stop leaning on.
  const members = (records) => new Set(records.flatMap((record) => Object.keys(record)));
  const live = members(bundle.modes);
  const shown = members(bundle.modes.flatMap((mode) => mode.shown));
  for (const mode of FIXTURE.modes) {
    for (const key of Object.keys(mode)) assert.ok(live.has(key), `${mode.name}: the bundle has no mode member ${key}`);
    for (const each of mode.shown) for (const key of Object.keys(each)) assert.ok(shown.has(key), `${mode.name}: no shown member ${key}`);
  }
});

test("the keeps no setting reaches are the bundle's own list", () => {
  const unreached = EXAMPLES.filter(([mode, shown]) => !exampleCustom(mode, shown).reached).map(([, , id]) => id);
  assert.deepEqual(unreached, UNREACHED);
});

test("each mode offers one button a picture: 286 of the 291 keeps", () => {
  const offered = bundle.modes.flatMap((mode) => offeredExamples(mode, encode).map(({ index }) => `${mode.style}__${index}`));
  assert.equal(offered.length, 286);
  assert.equal(EXAMPLES.length, 291);
  // star-eye's third keep draws its second's picture under the published settings (kept at
  // the same place under a round variant; draped-folds' second, the same, is reached by its
  // knobs since 129 and offered again). Since 111, dew-bloom's fourth and cube-facets' sixth
  // are its try-again re-keeps of the showcase tile at c06, filed into the entry the first
  // showcase keep opens on: the same button as dew-bloom's second and cube-facets' second.
  // Since 129, two of the merged `_log` Examples dew-bloom gained draw an earlier button's
  // picture under the published settings, no knob reaching `transform: log`.
  const unoffered = ["cube_facets__5", "dew_bloom__3", "dew_bloom__8", "dew_bloom__9", "star_eye__2"];
  assert.deepEqual(
    EXAMPLES.map(([, , id]) => id).filter((id) => !offered.includes(id)),
    unoffered,
  );
  const unreached = bundle.modes.flatMap((mode) =>
    offeredExamples(mode, encode).filter(({ reached }) => !reached).map(({ index }) => `${mode.style}__${index}`),
  );
  assert.deepEqual(
    unreached,
    UNREACHED.filter((id) => !unoffered.includes(id)),
  );
});

test("an example's link is a fixed point, and reads back as the example's request", () => {
  for (const [mode, shown, id] of [...EXAMPLES, ...FIXTURE.modes.flatMap((each) => each.shown.map((one) => [each, one, one.keep]))]) {
    const carrier = FIXTURES.get(mode.name) === mode ? FIXTURE : bundle;
    const context = carrier === FIXTURE ? FIXED : CONTEXT;
    const query = exampleQuery(mode, shown, { palette: "twilight_shifted", encode });
    const view = parse(query, context);
    assert.equal(canonicalize(emit(view, context), context), emit(view, context), id);
    assert.deepEqual(view.custom, exampleCustom(mode, shown).custom, id);
    const request = requestOf({ bundle: carrier, mode, custom: view.custom, view, maxiter: view.maxiter, width: 640, height: 400 });
    const { location } = request;
    assert.equal(familyOf(location.family), familyOf(shown.location.family), id);
    assert.equal(location.family.degree ?? 2, shown.location.family.degree ?? 2, id);
    const named = Object.fromEntries(constantsOf(shown.location.family));
    const drawn = Object.fromEntries(constantsOf(location.family));
    assert.deepEqual(Object.keys(drawn), Object.keys(named), id);
    for (const key of Object.keys(named)) assert.equal(Number(drawn[key]), Number(named[key]), `${id} ${key}`);
    assert.deepEqual(location.viewport, shown.location.viewport, id);
    assert.equal(location.maxiter, shown.location.maxiter, id);
    assert.deepEqual(location.projection ?? null, shown.location.projection ?? null, id);
    assert.deepEqual(request.colormap, carrier.colormaps[shown.colormap], id);
    assert.deepEqual(request.resolution, [640, 400]);
    assert.equal(request.supersample, 2);
  }
});

test("every unset knob draws the stack's own member at every entry of every mode", () => {
  // What the slider shows is the picture (022_bug_hunt): the rest, written through the
  // knob, lands on the member the stack already draws.
  for (const each of bundle.modes) {
    for (const entry of palettesOf(each)) {
      for (const knob of each.knobs) {
        const rest = knobRest(each, entry, knob);
        const custom = { ...freshCustom(each.name), palette: entry === palettesOf(each)[0] ? null : entry.colormap };
        const target = knob.set[0];
        const path = typeof target === "string" ? target : target.path;
        const steps = path.split("/").slice(1);
        const drawn = steps.reduce((node, step) => node?.[step], stackOf(each, custom));
        const asSet = steps.reduce((node, step) => node?.[step], turned(stackOf(each, custom), [knob], { [knob.name]: rest }));
        if (typeof drawn === "number") assert.ok(Math.abs(asSet - drawn) < 1e-9, `${each.name} ${entry.colormap} ${knob.name}`);
      }
    }
  }
});

test("each mode carries its palette set, the mode's own map first, every map in the bundle", () => {
  for (const mode of bundle.modes) {
    const set = palettesOf(mode);
    assert.ok(set.length >= 1, mode.name);
    assert.equal(set[0].colormap, mode.palette, `${mode.name}'s default is its own map`);
    assert.deepEqual(set[0].values, {}, `${mode.name}'s default is the stack's own`);
    assert.equal(new Set(set.map((entry) => entry.colormap)).size, set.length, `${mode.name} names a map once`);
    for (const entry of set) assert.ok(bundle.colormaps[entry.colormap], `${mode.name}: ${entry.colormap} is carried`);
  }
  // `bench/custom-counts.mjs`'s `brass-foam` line.
  assert.deepEqual(
    palettesOf(modes.get("brass-foam")).map((entry) => entry.colormap),
    ["bronze_packing", "magma", "teal_tunnel", "twilight", "greenhorn"],
  );
});

test("an unset knob's rest is the bundle's, at every entry of every mode", () => {
  // Wallpapers 087 writes each entry's `rests` (`style_palettes.knob_rest`, read as
  // `knobRest` reads it); the page derives its own from the stack, held to them here.
  for (const mode of bundle.modes) {
    for (const entry of palettesOf(mode)) {
      for (const knob of mode.knobs) {
        const rest = knobRest(mode, entry, knob);
        assert.equal(rest, entry.rests?.[knob.name] ?? knob.default, `${mode.name} ${entry.colormap} ${knob.name}`);
        assert.ok(rest >= knob.range[0] && rest <= knob.range[1], `${mode.name} ${entry.colormap} ${knob.name} in range`);
      }
      for (const name of Object.keys(entry.rests ?? {})) {
        assert.ok(mode.knobs.some((knob) => knob.name === name), `${mode.name} ${entry.colormap}: ${name} is a knob`);
      }
    }
  }
});

test("a download names the Example its view is at, at every Example of every mode", () => {
  for (const mode of bundle.modes) {
    for (const [number, { shown }] of offeredExamples(mode, encode).entries()) {
      const view = parse(exampleQuery(mode, shown, { palette: "twilight_shifted", encode }), CONTEXT);
      assert.equal(exampleAt(mode, view, encode), number + 1, `${mode.name} ${number + 1}`);
    }
  }
});

test("the bundle as baked names thirty-two old names, each opening a mode it carries", () => {
  // Wallpapers 083's `style bundle`: the styles merged into satin-spiral, smooth-bands,
  // glass-beads and feather-plumes, and since 129 dew_bloom_log and chrome_whorl_log, each
  // also in its hyphenated spelling (`bench/custom-counts.mjs`'s `aliases` line). Which old
  // name opens which mode is the fixture's to test, below; here only that each still lands.
  const baked = aliasesOf(bundle);
  assert.equal(baked.size, 32);
  // The two merged modes' site names (Matt, 2026-11-28): a saved link naming one opens the
  // mode it went into, and is written back under that mode's name.
  for (const [old, into] of [
    ["dew-bloom-log", "dew-bloom"],
    ["chrome-whorl-log", "chrome-whorl"],
  ]) {
    assert.equal(baked.get(old)?.name, into, old);
    const view = parse(`v=4&custom=${old}`, CONTEXT);
    assert.equal(view.custom.name, into, old);
    assert.match(emit(view, CONTEXT), new RegExp(`custom=${into}(&|$)`), old);
  }
  for (const [old, { name, palette }] of baked) {
    const mode = modes.get(name);
    assert.ok(mode, `${old} opens ${name}, which the bundle carries`);
    assert.ok(!modes.has(old), `${old} is not also a mode's own name`);
    if (palette !== null) {
      assert.ok(palettesOf(mode).slice(1).some((entry) => entry.colormap === palette), `${old}: ${palette} is of ${name}'s set`);
    }
    const view = parse(`v=4&custom=${encode(old)}`, CONTEXT);
    assert.deepEqual([view.custom.name, view.custom.palette], [name, palette], old);
  }
});

test("the whole-number members are the module's own list", (context) => {
  // A second copy lives here (`wholeKnob`, `turned`); a member added next door only would
  // give its slider a fractional step (004_bug_hunt). Read from the sibling checkout where
  // this machine has one.
  const settings = new URL("../local.toml", import.meta.url);
  const root = existsSync(settings) ? /wallpapers_root\s*=\s*"([^"]+)"/.exec(readFileSync(settings, "utf8"))?.[1] : null;
  const source = root ? `${root}/style-wasm/src/lib.rs` : null;
  if (!source || !existsSync(source)) {
    context.skip("no wallpapers checkout named in local.toml");
    return;
  }
  const line = /INTEGER_MEMBERS: \[&str; \d+\] = \[([^\]]*)\]/.exec(readFileSync(source, "utf8"));
  assert.ok(line, "lib.rs still spells INTEGER_MEMBERS");
  const theirs = [...line[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]).sort();
  assert.deepEqual([...INTEGER_MEMBERS].sort(), theirs);
});

// ---------------------------------------------------------------- mechanics, on the fixture

test("an example opens at the mode's defaults, plus the setting that reproduces its keep", () => {
  const placed = exampleCustom(TUNNEL, TUNNEL.shown[0]);
  assert.ok(placed.reached);
  assert.deepEqual(placed.custom.knobs, { turns: 3 });
  assert.deepEqual(placed.custom.projection, { twist: -0.23153, ring: 5.0 });
  // A keep drawn without the tone pass opens with Auto tone off.
  assert.deepEqual(
    LOBES.shown.map((shown) => exampleCustom(LOBES, shown).custom.autotone),
    [true, false],
  );
  assert.deepEqual(exampleCustom(FOAM, FOAM.shown[0]).custom, {
    name: "test-foam",
    palette: null,
    knobs: {},
    matched: true,
    autotone: true,
    projection: null,
  });
});

test("a Phoenix place opens with its constants, the engine's defaults where it names none", () => {
  const view = parse(exampleQuery(FEATHER, FEATHER.shown[0], { palette: "twilight_shifted", encode }), FIXED);
  assert.equal(view.family, "phoenix");
  const { location } = requestOf({ bundle: FIXTURE, mode: FEATHER, custom: view.custom, view, maxiter: view.maxiter, width: 8, height: 5 });
  assert.deepEqual(location.family.c.map(Number), [0.5667, 0]);
  assert.deepEqual(location.family.p.map(Number), [-0.5, 0]);
  assert.deepEqual(location.family.z_prev.map(Number), [0, 0]);
});

test("each level is a select entry of its own, in Matt's order, and a mode's level is its record's", () => {
  assert.deepEqual(
    LEVELS.map(({ option, label }) => [option, label]),
    [
      ["custom-great", "Custom: Great"],
      ["custom-good", "Custom: Good"],
      ["custom-okay", "Custom: Okay"],
    ],
  );
  assert.equal(levelOf(FOAM), "great");
  assert.equal(levelOf(FEATHER), "good");
  // A bundle from before the levels named a tier: lab is okay, the rest great.
  assert.equal(levelOf({ name: "old", tier: "lab" }), "okay");
  assert.equal(levelOf({ name: "old" }), "great");
  // Within a level, by rank, whatever the bundle's order.
  assert.deepEqual(rankedOf(FIXTURE, "great").map((mode) => mode.name), ["test-foam", "test-lobes"]);
  assert.deepEqual(rankedOf(FIXTURE, "okay").map((mode) => mode.name), ["test-tunnel"]);
  // A link names the mode, never the level: every mode's link is `custom=<name>`.
  const view = parse("v=4&custom=test-feather", FIXED);
  assert.equal(view.custom.name, "test-feather");
  assert.equal(emit(view, FIXED), "v=4&custom=test-feather&p=twilight_shifted");
});

test("Auto tone off drops the stack's tone pass and nothing else", () => {
  const custom = { name: LOBES.name, knobs: {}, matched: true, autotone: false, projection: null };
  const { tone, ...rest } = LOBES.stack;
  assert.ok(tone);
  assert.deepEqual(stackOf(LOBES, custom), rest);
  assert.equal(stackOf(LOBES, { ...custom, autotone: true }), LOBES.stack);
});

test("Matched palette off draws the view's palette, reversed by Reverse", () => {
  const view = parse(`v=4&custom=test-lobes&matched=0&p=Blues&reverse=1`, FIXED);
  const baked = { kind: "sequential", stops: [[0, [0, 0, 0]], [0.25, [10, 10, 10]], [1, [255, 255, 255]]] };
  const request = requestOf({ bundle: FIXTURE, mode: LOBES, custom: view.custom, view, maxiter: 500, stopsOf: () => baked, width: 8, height: 5 });
  assert.equal(request.colormap.kind, "sequential");
  assert.deepEqual(request.colormap.stops, [[0, [255, 255, 255]], [0.75, [10, 10, 10]], [1, [0, 0, 0]]]);
  assert.deepEqual(libraryColormap("Blues", baked).stops, baked.stops);
});

test("the custom keys round-trip, defaults left out, knobs in the mode's order", () => {
  const knobs = "sparkle:0.5,light_angle:90,gloss:0.9";
  const view = parse(`v=4&f=multibrot3&custom=test-lobes&knobs=${knobs}&autotone=0&matched=0&p=Blues`, FIXED);
  // gloss 0.9 is its default, so it is not held; light_angle comes first in the mode's order.
  assert.deepEqual(view.custom.knobs, { light_angle: 90, sparkle: 0.5 });
  assert.equal(emit(view, FIXED), "v=4&f=multibrot3&custom=test-lobes&knobs=light_angle:90,sparkle:0.5&matched=0&autotone=0&p=Blues");
});

test("under a custom mode the engine mode's keys are read, held to their rules, and dropped", () => {
  const view = parse("v=4&m=smooth_stripe&density=4&custom=test-lobes&p=twilight_shifted", FIXED);
  assert.equal(view.mode, "smooth");
  assert.deepEqual(view.params, {});
  assert.equal(emit(view, FIXED), "v=4&custom=test-lobes&p=twilight_shifted");
  assert.throws(() => parse("v=4&m=smooth_stripe&density=x&custom=test-lobes", FIXED), PermalinkError);
});

test("a link without a custom mode is the string it always was", () => {
  const plain = "v=4&f=julia&cx=0&cy=0&m=smooth_stripe&density=4&p=twilight_shifted";
  const view = parse(plain, FIXED);
  assert.equal(view.custom, null);
  assert.equal(emit(view, FIXED), plain);
});

test("a custom link that cannot be read is refused in a sentence", () => {
  const refused = [
    "v=4&custom=no-such-mode",
    "v=4&knobs=sparkle:0.2",
    "v=4&matched=0",
    "v=4&custom=test-lobes&knobs=web_width:9",
    "v=4&custom=test-lobes&knobs=no_knob:1",
    "v=4&custom=test-lobes&knobs=web_width",
    "v=4&custom=test-lobes&knobs=web_width:0.1,web_width:0.11",
    "v=4&custom=test-lobes&matched=2",
    "v=4&custom=test-lobes&projection=twist:0.1",
    "v=4&custom=test-tunnel&projection=twist:x",
  ];
  for (const query of refused) {
    assert.throws(() => parse(query, FIXED), PermalinkError, query);
    try {
      parse(query, FIXED);
    } catch (error) {
      assert.doesNotMatch(error.message, /"knobs"|"custom"|"matched"|"projection"/, query);
    }
  }
});

test("a whole-number knob in a link reads as the number the module draws", () => {
  // 004_bug_hunt: `turns:4.5` drew 4 turns while the box and the slider said 5.
  const read = (query) => parse(query, FIXED).custom.knobs;
  assert.deepEqual(read("v=4&custom=test-tunnel&knobs=turns:4.5"), { turns: 4 });
  assert.deepEqual(read("v=4&custom=test-tunnel&knobs=turns:3.5"), { turns: 4 });
  assert.deepEqual(read("v=4&custom=test-tunnel&knobs=turns:5.4"), {}, "5 is the default, left out");
  // A fractional knob is read as written.
  assert.deepEqual(read("v=4&custom=test-tunnel&knobs=arch_glow:0.45"), { arch_glow: 0.45 });
  const once = emit(parse("v=4&custom=test-tunnel&knobs=turns:4.5", FIXED), FIXED);
  assert.equal(emit(parse(once, FIXED), FIXED), once, "and the link it writes is a fixed point");
  // Another whole member than `turns`: a stir's `steps`, as stirred-ink's stir length.
  assert.deepEqual(read("v=4&custom=test-lobes&knobs=stir_length:3.5"), { stir_length: 4 });
  assert.deepEqual(read("v=4&custom=test-lobes&knobs=stir_length:3.4"), {}, "3 is the default, left out");
});

test("a knob target's min holds its write at the floor, as the module's with_knobs does", () => {
  // wallpapers 116: veil-drift's Brightness writes p10 = max(0, v - 0.162) beside the median.
  const brightness = LOBES.knobs.find((each) => each.name === "brightness");
  assert.equal(brightness.set[1].min, 0);
  const low = turned(LOBES.stack, [brightness], { brightness: brightness.range[0] });
  assert.equal(low.tone.median, brightness.range[0]);
  assert.equal(low.tone.p10, 0);
  const high = turned(LOBES.stack, [brightness], { brightness: 0.5 });
  assert.equal(high.tone.p10, 0.5 - 0.162);
});

test("an unset knob is at its palette's tuned value, which the link leaves out and nothing else", () => {
  // 022_bug_hunt: greenhorn tunes brass-foam's Star rays to 0.5 (default 0.3); the slider
  // said 0.3, and setting 0.3 was read as no setting, which drew 0.5.
  const star = FOAM.knobs.find((each) => each.name === "star_rays");
  const green = palettesOf(FOAM).find((entry) => entry.colormap === "test_green");
  assert.equal(knobRest(FOAM, green, star), 0.5);
  assert.equal(knobRest(FOAM, palettesOf(FOAM)[0], star), star.default);
  const read = (query) => parse(query, FIXED).custom.knobs;
  assert.deepEqual(read("v=4&custom=test-foam&tuned=test_green&knobs=star_rays:0.3"), { star_rays: 0.3 });
  assert.deepEqual(read("v=4&custom=test-foam&tuned=test_green&knobs=star_rays:0.5"), {}, "its rest");
  assert.deepEqual(read("v=4&custom=test-foam&knobs=star_rays:0.3"), {}, "the default palette's rest");
  for (const query of ["v=4&custom=test-foam&tuned=test_green&knobs=star_rays:0.3&p=twilight_shifted", "v=4&custom=test-foam&tuned=test_green&p=twilight_shifted"]) {
    assert.equal(emit(parse(query, FIXED), FIXED), query);
  }
});

test("a download names nothing at any other place than an Example's", () => {
  const view = parse(exampleQuery(FEATHER, FEATHER.shown[0], { palette: "twilight_shifted", encode }), FIXED);
  assert.equal(view.family, "phoenix");
  assert.equal(exampleAt(FEATHER, view, encode), 1);
  const moved = { ...view, x: { text: "0.1", value: 0.1 } };
  assert.equal(exampleAt(FEATHER, moved, encode), null);
  // Another family at the same viewport is another place.
  assert.equal(exampleAt(FEATHER, { ...view, family: "mandelbrot" }, encode), null);
});

test("a palette set is the record's own array, the same every call", () => {
  // Callers tell the default by identity (`entry === palettesOf(mode)[0]`); a mode with no
  // set gets one entry, its own map, and the same one each time.
  assert.equal(palettesOf(FOAM), FOAM.palettes);
  assert.equal(palettesOf(FOAM), palettesOf(FOAM));
  assert.deepEqual(palettesOf(FEATHER), [{ colormap: "test_feather", values: {} }]);
  assert.equal(palettesOf(FEATHER), palettesOf(FEATHER));
});

test("a palette of the set is in the link as `tuned`, the default never, and reads back", () => {
  const view = parse("v=4&custom=test-foam&p=twilight_shifted", FIXED);
  assert.equal(view.custom.palette, null);
  const on = { ...view, custom: { ...view.custom, palette: "Test Vellum" } };
  const query = emit(on, FIXED);
  assert.equal(query, "v=4&custom=test-foam&tuned=Test%20Vellum&p=twilight_shifted");
  assert.equal(parse(query, FIXED).custom.palette, "Test Vellum");
  assert.equal(canonicalize(query, FIXED), query);
  // Naming the mode's own map is the default, and is not written back.
  assert.equal(emit(parse("v=4&custom=test-foam&tuned=test_foam", FIXED), FIXED), "v=4&custom=test-foam&p=twilight_shifted");
  for (const refused of ["v=4&custom=test-foam&tuned=Blues", "v=4&tuned=test_magma", "v=4&custom=test-lobes&tuned=test_magma"]) {
    assert.throws(() => parse(refused, FIXED), PermalinkError, refused);
  }
});

test("a palette of the set draws its own map with Matched palette, and the view's without", () => {
  const view = parse("v=4&custom=test-foam&tuned=test_magma", FIXED);
  const request = requestOf({ bundle: FIXTURE, mode: FOAM, custom: view.custom, view, maxiter: 500, width: 8, height: 5 });
  assert.deepEqual(request.colormap, FIXTURE.colormaps.test_magma);
  const off = parse("v=4&custom=test-foam&tuned=test_magma&matched=0&p=Blues", FIXED);
  const baked = { kind: "sequential", stops: [[0, [0, 0, 0]], [1, [255, 255, 255]]] };
  const plain = requestOf({ bundle: FIXTURE, mode: FOAM, custom: off.custom, view: off, maxiter: 500, stopsOf: () => baked, width: 8, height: 5 });
  assert.equal(plain.colormap.name, "Blues");
});

test("a palette switch keeps the place a recolour holds; a pan, a size or another mode does not", () => {
  const at = (query, width = 8, other = FOAM) => {
    const view = parse(query, FIXED);
    return placeOf(requestOf({ bundle: FIXTURE, mode: other, custom: view.custom, view, maxiter: 500, width, height: 5 }));
  };
  const here = at("v=4&custom=test-foam");
  assert.equal(at("v=4&custom=test-foam&tuned=test_magma"), here);
  assert.equal(at("v=4&custom=test-foam&autotone=0"), here, "the module refuses what its frame cannot serve");
  assert.notEqual(at("v=4&custom=test-foam&x=0.25"), here);
  assert.notEqual(at("v=4&custom=test-foam", 16), here);
  assert.notEqual(at("v=4&custom=test-foam", 8, LOBES), here);
});

test("a palette's tuned values are written over the stack whole, tone pass and all", () => {
  const base = { layers: [{ color: { rgb: "#000000" }, opacity: 1 }, { opacity: 0.5 }], tone: { median: 0.2 } };
  const mode = {
    name: "test",
    palette: "a",
    stack: base,
    knobs: [],
    palettes: [
      { colormap: "a", values: {} },
      { colormap: "b", values: { "/layers/0/color": { rgb: "#5a7cff" }, "/layers/1/opacity": 0.0, "/tone/median": 0.3 } },
    ],
  };
  const custom = { ...freshCustom("test"), palette: "b" };
  const tuned = { layers: [{ color: { rgb: "#5a7cff" }, opacity: 1 }, { opacity: 0.0 }], tone: { median: 0.3 } };
  assert.deepEqual(stackOf(mode, custom), tuned);
  assert.deepEqual(base.layers[0].color, { rgb: "#000000" }, "the bundle's stack is not written");
  assert.equal(stackOf(mode, freshCustom("test")), base, "the default is the stack itself");
  assert.deepEqual(stackOf(mode, { ...custom, autotone: false }), { layers: tuned.layers });
  assert.deepEqual(withValues(base, { "/layers/9/opacity": 0.0 }), base, "a pointer naming nothing writes nothing");
});

test("an old name of a style merged into a mode opens that mode, on the palette that was it", () => {
  const merged = structuredClone(FIXTURE);
  const mode = merged.modes.find((each) => each.name === "test-foam");
  mode.aliases = ["old_foam", { name: "older-foam", colormap: "test_magma" }, "plain_foam"];
  mode.palettes.find((entry) => entry.colormap === "test_copper").was = "old_foam";
  const context = { ...CONTEXT, customs: contractOf(merged) };
  assert.deepEqual(aliasesOf(merged).get("old_foam"), { name: "test-foam", palette: "test_copper" });
  const view = parse("v=4&custom=old_foam", context);
  assert.equal(view.custom.name, "test-foam");
  assert.equal(view.custom.palette, "test_copper");
  assert.equal(emit(view, context), "v=4&custom=test-foam&tuned=test_copper&p=twilight_shifted");
  assert.equal(parse("v=4&custom=older-foam", context).custom.palette, "test_magma");
  assert.equal(parse("v=4&custom=plain_foam", context).custom.palette, null, "no entry kept: the default");
  // A link's own `tuned` outranks the alias's palette.
  assert.equal(parse("v=4&custom=old_foam&tuned=test_green", context).custom.palette, "test_green");
});

// ---------------------------------------------------------------- pool and tiles, no modes

test("tiles cover the picture once, the centre's first", () => {
  for (const [width, height] of [[640, 400], [1000, 563], [97, 13]]) {
    const tiles = tilesOf(width, height);
    const covered = new Uint8Array(width * height);
    for (const tile of tiles) {
      for (let y = tile.y; y < tile.y + tile.height; y++) {
        for (let x = tile.x; x < tile.x + tile.width; x++) covered[y * width + x] += 1;
      }
    }
    assert.ok(covered.every((count) => count === 1), `${width}x${height}`);
    const first = tiles[0];
    assert.ok(first.x <= width / 2 && width / 2 <= first.x + first.width);
  }
});

test("a whole-number member rounds half to even, as the module does", () => {
  assert.deepEqual([2.5, 3.5, -2.5, 4.4, 4.6].map(roundEven), [2, 4, -2, 4, 5]);
});

test("the pool takes half the machine's threads, one to eight", () => {
  assert.equal(poolSize(1), 1);
  assert.equal(poolSize(12), 6);
  assert.equal(poolSize(64), 8);
});

test("a custom pass fits its workers' memory: fewer workers for a large picture, none past one's", () => {
  // 004_bug_hunt: every worker measures the whole frame, 90 to 250 bytes a sample over the
  // nine modes, and a wasm memory never shrinks.
  assert.ok(MAX_CUSTOM_SAMPLES * BYTES_PER_SAMPLE <= WORKER_MEMORY);
  assert.ok(WORKER_MEMORY < 4 * 2 ** 30);
  assert.ok(MAX_CUSTOM_SAMPLES >= 2560 * 1440 * 4, "a 1440p download at 4x is still offered");
  assert.ok(3840 * 2160 * 4 > MAX_CUSTOM_SAMPLES, "a 4K download at 4x is refused rather than trapping");
  // A typical screen keeps its whole pool; a download a worker can barely hold runs on one.
  assert.equal(workersFor(1200 * 750 * 4, 6), 6);
  assert.equal(workersFor(2560 * 1440 * 4, 8), 1);
  for (const samples of [1e5, 4e6, 8e6, 14e6]) {
    for (const size of [1, 3, 8]) {
      const workers = workersFor(samples, size);
      assert.ok(workers >= 1 && workers <= size);
      assert.ok(workers === 1 || workers * samples * BYTES_PER_SAMPLE <= PASS_MEMORY, `${samples} on ${size}`);
    }
  }
});
