// The style module's calling convention, once: `style-worker.js` and the Node benches
// (`bench/custom-parity.mjs`, `bench/custom-memory.mjs`) all go through it.
//
// It transcribes the sibling's `fractal-wallpapers/style-wasm/js/style-wasm.mjs`, which is
// not served from here (`fractal-wallpapers/engine/README.md`, *The style module*). Every
// answer is a pointer the caller frees: `[u32 length][JSON]`, `[u32 length][text]` for
// `last_error`, `[u32 length][bytes]` for `export_measure`, or bare RGBA whose length the
// caller knows. A pointer arrives as a signed i32, so past 2 GiB of memory it would read
// negative: every one is taken `>>> 0` here, which is why there is one copy (023 found the
// hand-kept copies had drifted on exactly that).

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The calls over one instance's exports. */
export function glue(wasm) {
  /** A `[u32 length][text]` answer as it is, read and freed: `last_error` is a sentence. */
  const plain = (pointer) => {
    pointer >>>= 0;
    const length = new DataView(wasm.memory.buffer).getUint32(pointer, true);
    const value = decoder.decode(new Uint8Array(wasm.memory.buffer, pointer + 4, length).slice());
    wasm.dealloc(pointer, length + 4);
    return value;
  };

  /** A `[u32 length][JSON]` answer, read and freed. */
  const text = (pointer) => JSON.parse(plain(pointer));

  /** `name(ptr, len)`, or `name(handle, ptr, len)`, over `raw` copied in; its JSON answer
   *  out. `raw` is bytes, or a string sent as UTF-8. */
  const send = (name, handle, raw) => {
    const bytes = typeof raw === "string" ? encoder.encode(raw) : new Uint8Array(raw);
    const pointer = wasm.alloc(bytes.length) >>> 0;
    new Uint8Array(wasm.memory.buffer, pointer, bytes.length).set(bytes);
    const answer =
      handle === null ? text(wasm[name](pointer, bytes.length)) : text(wasm[name](handle, pointer, bytes.length));
    wasm.dealloc(pointer, bytes.length);
    return answer;
  };

  /** A session opened on a request (its JSON text); a refusal throws its reason. */
  const open = (request) => {
    const opened = send("open", null, request);
    if (!opened.ok) throw new Error(opened.why);
    return opened;
  };

  /** Bare RGBA as an `ArrayBuffer`, copied out and freed; a null pointer is the module's
   *  refusal, thrown as its `last_error`. */
  const rgba = (pointer, length) => {
    pointer >>>= 0;
    if (pointer === 0) throw new Error(plain(wasm.last_error()));
    const out = wasm.memory.buffer.slice(pointer, pointer + length);
    wasm.dealloc(pointer, length);
    return out;
  };

  /** A session's measures as an `ArrayBuffer` another instance's session of the same
   *  picture takes (`import_measure`). */
  const exported = (handle) => {
    const pointer = wasm.export_measure(handle) >>> 0;
    if (pointer === 0) throw new Error(plain(wasm.last_error()));
    const length = new DataView(wasm.memory.buffer).getUint32(pointer, true);
    const bytes = wasm.memory.buffer.slice(pointer + 4, pointer + 4 + length);
    wasm.dealloc(pointer, length + 4);
    return bytes;
  };

  return { wasm, plain, text, send, open, rgba, exported };
}
