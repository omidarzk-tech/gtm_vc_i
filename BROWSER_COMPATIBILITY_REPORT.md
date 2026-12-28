# BROWSER COMPATIBILITY REPORT (Chromium / Edge / Firefox on Windows 11 Pro 64-bit)

## 1. Target Browser Runtime Environment

Target browsers: current 64-bit releases of **Google Chrome / Microsoft Edge** (Dawn WebGPU backend via D3D12 on Windows) and **Mozilla Firefox** (wgpu WebGPU backend, enabled by default on 64-bit Windows as of Firefox 141 — [web.dev](https://web.dev/blog/webgpu-supported-major-browsers), [BrowserGaming](https://browsergaming.com/guides/no-webgpu-adapter-found/)).

---

## 2. Browser Security & Sandbox Restrictions

1. **No Raw Machine Code Execution (`W^X` / Wasm Sandbox)**:
   - Browsers cannot load a Windows PE32+ executable (`game_scarlett_master.exe`), resolve Xbox GDK/NT imports, or jump directly to x86-64 guest instructions inside the renderer process.
   - All CPU execution inside a browser tab must pass through **JavaScript** or **WebAssembly (`wasm32` / `wasm64`)**.
   - Even with **Memory64 (`wasm64`)** (available in Chrome/Edge 133+, Firefox 134+), Wasm code modules are immutable once compiled—dynamic JIT recompilation of guest x86-64 code requires emitting new `.wasm` bytecodes at runtime via `WebAssembly.compile()`, which is orders of magnitude slower than native `mprotect`/`VirtualProtect` JITs and subject to strict CSP/tab memory limits.
2. **Cross-Origin Isolation (`COOP` / `COEP`) Requirement**:
   - Multi-threaded Wasm (`pthreads` via `SharedArrayBuffer`) requires serving the app with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers (as seen in [`shadps4_web/web/server.cjs`](https://github.com/Shubin123/shadps4_web)).
   - On an i5-4210U (2 physical cores / 4 logical threads), spinning up many Web Workers for guest threads causes heavy OS scheduler contention alongside browser compositor, audio, and GPU IPC threads.
3. **Inter-Process GPU Sandboxing**:
   - All WebGPU and WebGL2 calls cross an IPC boundary into the browser's separate GPU process, adding command serialization overhead—especially noticeable in Firefox's current `wgpu` IPC layer ([webgpu.com](https://webgpu.com/stories/webgpu-hits-critical-mass-all-major-browsers/)).

---

## 3. Memory & Large Asset Streaming Limits

- **System RAM Constraint (8 GB on Windows 11 Pro)**:
  - Windows 11 Pro 64-bit + browser UI + GPU process typically consume **2.5–3.5 GB** at idle, leaving **~4.5–5.5 GB** of physical RAM available.
  - By contrast, [`ka1qux/clancy-larp`](https://github.com/ka1qux/clancy-larp#requirements) explicitly documents that the compatibility layer commits **24–30 GB** in a long session (requiring 32 GB RAM and ≥ 40 GB RAM+pagefile).
- **Browser Tab & `ArrayBuffer` Limits**:
  - `wasm32` is strictly capped at 4 GB linear memory. `wasm64` relaxes the virtual pointer width, but V8/SpiderMonkey enforces per-tab heap/reservation caps and fails allocations rapidly under 8 GB physical RAM pressure.
  - **File Access (`File System Access API` / `<input type="file" webkitdirectory>`)**:
    - Browsers *can* stream slices from user-selected local files using `File.slice(start, end).arrayBuffer()` without uploading anything to a server (Chromium's `showDirectoryPicker()` even supports random-access `FileSystemFileHandle.getFile()`).
    - However, Chromium/Firefox have no equivalent to **DirectStorage** or hardware BCPack decompression, and loading monolithic `.rpf` / archive files into memory crashes tabs—notice that [`shubin123/shadps4_web`](https://github.com/Shubin123/shadps4_web) explicitly warns: *"files over 1GB are skipped (they're held in memory)."*

---

## 4. Three-Category Feasibility Breakdown (Browser Platform)

### Technically Feasible and Implementable
- Local user-selected directory scanning and incremental byte-range streaming via `File.slice()` and Web Workers (`showDirectoryPicker` in Chromium/Edge; `webkitdirectory` in Firefox).
- Hardware-accelerated 2D/WebGL2/WebGPU rendering for browser-native games under 1 GB RAM footprint.
- Multi-threaded WebAssembly (`SharedArrayBuffer`) with COOP/COEP headers.

### Theoretically Possible but Requiring Extensive Development
- Custom block-level virtual filesystem (VFS) in Wasm backed by asynchronous `File.slice()` read-ahead caches and OPFS (Origin Private File System) staging, avoiding full-archive buffering.
- Dynamic x86-64 → Wasm64 micro-block translator (`WebAssembly.instantiate` chunking) to avoid pure interpreter speeds.

### Impractical Under Current Hardware or Browser Limitations
- Fitting an active Xbox Series S *GTA VI* virtual address space (24–30 GB commit) and multi-gigabyte shader/PSO caches inside a browser tab on an 8 GB RAM Windows 11 machine.
- Bypassing browser sandboxing to execute raw `game_scarlett_master.exe` native pages directly in-browser.
- Achieving real-time hardware-accelerated DirectStorage decompression inside JavaScript/Wasm on a 2-core 15W CPU.
