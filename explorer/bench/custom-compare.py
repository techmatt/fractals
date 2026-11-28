"""Hold the explorer's custom-mode pictures to the pipeline's, byte for byte.

    python explorer/bench/custom-compare.py <explorer dir> <native dir> [--png]

`<explorer dir>` holds `custom-parity.mjs`'s `<id>.rgba` and `results.jsonl` (or, with
`--png`, `custom-browser.mjs`'s downloads, `<id>.png`, and its `browser.jsonl`);
`<native dir>` holds the native engine's `<id>.native.png` at the same size, as
`custom-natives.mjs` draws them (or, against `--stack keep`, the sibling's `style
wasm-parity`, in its `artifacts/style-wasm/wasm-parity/`). The tolerance is the one item 026 set: on
Windows, identical bytes; elsewhere at most 2 steps on 0.5% of pixels, which nobody has
measured. Prints one line per example and exits 1 on any that misses.

A row stamped with its bundle's pin (`custom-pin.mjs`) is refused, as a `PIN` miss, when
the native beside it was drawn at other source trees (its `<id>.native.json`), from a dirty
sibling tree, or across a sibling commit: both sides at one pin, or the bytes say nothing.
A row with no pin, or a native with no record of its own (`wasm-parity`'s), is compared
and counted as unchecked. The natives' records also name the sibling's `src/` (the Python
that drew them), which no bundle pin carries: natives at more than one are said, not refused.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

#: Item 026's off-Windows allowance, unmeasured: a worst step and a share of pixels.
WORST_STEP = 2
SHARE = 0.005


def compare(native: bytes, rgb: bytes) -> tuple[int, int]:
    differ, worst = 0, 0
    if native != rgb:
        for i in range(0, len(native), 3):
            step = max(abs(native[i + k] - rgb[i + k]) for k in range(3))
            if step:
                differ += 1
                worst = max(worst, step)
    return differ, worst


def refusal(pin: dict | None, record: Path) -> str | None:
    """Why a row drawn at `pin` may not be held to the native whose pin `record` holds, or
    None; a row or native with no pin to read is the caller's to count."""
    native = json.loads(record.read_text())
    if native.get("dirty"):
        return "native drawn from uncommitted sibling sources"
    if native.get("moved"):
        return "the sibling moved while the native was drawn"
    ours, theirs = pin["trees"], native["trees"]
    # The trees the bundle was pinned at; a native also names `src`, held across the natives.
    differ = sorted(tree for tree in ours if ours[tree] != theirs.get(tree))
    if differ:
        return (
            f"bundle pinned at {str(pin['commit'])[:8]}, native at {native['commit'][:8]}: "
            f"{', '.join(differ)} differ"
        )
    return None


def main(argv: list[str]) -> int:
    ours, theirs = Path(argv[0]), Path(argv[1])
    png = "--png" in argv
    record = ours / ("browser.jsonl" if png else "results.jsonl")
    missed = refused = unchecked = 0
    drawn_at: dict[str, set[str]] = {}
    last = {}
    if png and not record.exists():
        ids = sorted(path.stem for path in ours.glob("*__*.png"))
    else:
        # Both benches append, so a rerun into one directory repeats an id: its last row is
        # the one that counts. A refused row is a miss, and so, with `--png`, is a download
        # that never landed; a button the page rightly does not offer is skipped.
        for line in record.read_text().splitlines():
            if line.strip():
                row = json.loads(line)
                last[row["id"]] = row
        ids = sorted(ident for ident, row in last.items() if row["ok"] and "skipped" not in row)
        for ident, row in sorted(last.items()):
            if not row["ok"]:
                print(f"{ident:<24} REFUSED {row.get('why', 'no download landed')}  MISS")
                refused += 1
        missed = refused
    for ident in ids:
        # A missing native is a miss said by name, not a traceback: an id a rerun left from an
        # older bundle, an Example no reference was drawn for, or a keep no longer offered.
        if not (theirs / f"{ident}.native.png").exists():
            print(f"{ident:<24} NO NATIVE  MISS")
            missed += 1
            continue
        pin, record = last.get(ident, {}).get("pin"), theirs / f"{ident}.native.json"
        if record.exists():
            for tree, id_ in json.loads(record.read_text())["trees"].items():
                drawn_at.setdefault(tree, set()).add(id_)
        if pin is None or not record.exists():
            unchecked += 1
        elif (why := refusal(pin, record)) is not None:
            print(f"{ident:<24} PIN {why}  MISS")
            missed += 1
            continue
        with Image.open(theirs / f"{ident}.native.png") as picture:
            native = picture.convert("RGB")
            size = native.size
            native = native.tobytes()
        if png:
            with Image.open(ours / f"{ident}.png") as picture:
                rgb = picture.convert("RGB").tobytes()
        else:
            rgba = (ours / f"{ident}.rgba").read_bytes()
            rgb = bytearray(len(rgba) // 4 * 3)
            rgb[0::3], rgb[1::3], rgb[2::3] = rgba[0::4], rgba[1::4], rgba[2::4]
            rgb = bytes(rgb)
        if len(rgb) != len(native):
            print(f"{ident:<24} SIZE {len(rgb)} bytes against {size}")
            missed += 1
            continue
        differ, worst = compare(native, rgb)
        pixels = size[0] * size[1]
        verdict = "identical" if differ == 0 else f"{differ} px differ, worst {worst}"
        within = differ == 0 or (
            sys.platform != "win32" and worst <= WORST_STEP and differ <= SHARE * pixels
        )
        missed += not within
        print(f"{ident:<24} {verdict}{'' if within else '  MISS'}")
    total = len(ids) + refused
    print(f"{total - missed} of {total} within item 026's tolerance")
    if unchecked:
        print(f"{unchecked} not held to a pin (no pin on the row, or no record beside the native)")
    for tree, ids_ in sorted(drawn_at.items()):
        if len(ids_) > 1:
            print(f"note: the natives were drawn at {len(ids_)} versions of the sibling's {tree}/")
    return 1 if missed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
