// One worker, one `style.wasm` instance, one custom-mode session at a time.
//
// The custom render modes' half of the pool: `style.js` keeps several of
// these, each with the compiled module cloned in, and hands each the same request. A
// worker's whole job is the module's own calls (`fractal-wallpapers/engine/README.md`,
// *The style module*): open a session, measure it, draw tiles of it against that measure,
// or draw a small picture whole. Every answer names the job it belongs to, so the page
// drops what a cancelled pass finishes; a call already running cannot be interrupted, so
// a pass that must stop at once terminates the worker instead (`StylePool.cancel`).
//
// The calling convention is `style-glue.js`'s, shared with the Node benches; this is a
// module worker (`style.js` spawns it `type: "module"`), so it imports it.

import { glue } from "./style-glue.js";

let calls = null;
let session = 0;

function close() {
  if (session) calls.wasm.close(session);
  session = 0;
}

function open(request) {
  close();
  const answer = calls.open(request);
  session = answer.handle;
  return answer;
}

self.onmessage = (event) => {
  const message = event.data;
  if (message.kind === "start") {
    calls = glue(new WebAssembly.Instance(message.module, {}).exports);
    self.postMessage({ kind: "ready" });
    return;
  }
  const { job } = message;
  const started = performance.now();
  try {
    // Inside the `try`: a message after a failed start is answered `failed`, not thrown.
    const { wasm, text, send, rgba, exported } = calls;
    if (message.kind === "open") {
      const summary = open(message.request);
      self.postMessage({ kind: "opened", job, summary, elapsed: performance.now() - started });
    } else if (message.kind === "measure") {
      const [width, height, supersample] = message.frame ?? [0, 0, 0];
      const report = text(wasm.measure(session, width, height, supersample));
      if (!report.ok) throw new Error(report.why);
      self.postMessage({ kind: "measured", job, report, elapsed: performance.now() - started });
    } else if (message.kind === "export") {
      // The session's measures as bytes another worker's session of the same picture
      // takes (`import`), so one worker measures and the pool tiles.
      const bytes = exported(session);
      self.postMessage({ kind: "exported", job, bytes, elapsed: performance.now() - started }, [bytes]);
    } else if (message.kind === "import") {
      const report = send("import_measure", session, message.bytes);
      if (!report.ok) throw new Error(report.why);
      self.postMessage({ kind: "measured", job, report, elapsed: performance.now() - started });
    } else if (message.kind === "recolour") {
      // The session re-measured under another request at the same place and size, from
      // the frame its last `measure` kept: no orbit iterated. Refused, the session is as
      // it was, and the pass measures afresh.
      const report = send("recolour", session, message.request);
      self.postMessage({ kind: "recoloured", job, report, elapsed: performance.now() - started });
    } else if (message.kind === "tile") {
      const { x, y, width, height } = message;
      const pixels = rgba(wasm.tile(session, x, y, width, height), width * height * 4);
      self.postMessage(
        { kind: "tile", job, x, y, width, height, pixels, elapsed: performance.now() - started },
        [pixels],
      );
    } else if (message.kind === "whole") {
      // The open session's picture in one pass: a style with a post stage (`post` in its
      // summary) reads the whole frame, so the module refuses it a tile.
      const { width, height } = message;
      const pixels = rgba(wasm.frame(session), width * height * 4);
      self.postMessage(
        { kind: "tile", job, x: 0, y: 0, width, height, pixels, elapsed: performance.now() - started },
        [pixels],
      );
    } else if (message.kind === "frame") {
      // A small picture whole, in a session of its own that is closed after: the
      // preview, which must not disturb the session the tiles are drawn in.
      const kept = session;
      session = 0;
      let summary;
      let pixels;
      try {
        summary = open(message.request);
        pixels = rgba(wasm.frame(session), summary.resolution[0] * summary.resolution[1] * 4);
      } finally {
        close();
        session = kept;
      }
      const [width, height] = summary.resolution;
      self.postMessage(
        { kind: "frame", job, width, height, pixels, elapsed: performance.now() - started },
        [pixels],
      );
    } else if (message.kind === "close") {
      close();
      self.postMessage({ kind: "closed", job });
    }
  } catch (error) {
    self.postMessage({ kind: "failed", job, why: String(error?.message ?? error) });
  }
};
