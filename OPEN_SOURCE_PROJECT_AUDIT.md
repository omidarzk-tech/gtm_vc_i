# OPEN-SOURCE PROJECT AUDIT

All conclusions below are derived from inspecting actual repository documentation, build scripts, crate/source structures, and issue trackers—not marketing claims.

---

## Summary Comparison Matrix

| Project | Target Console | Host Execution Model | Runs Real Series S GTA VI? | Browser / WebGPU? | Works on GeForce 840M? | Required GPU Tier |
|---|---|---|---|---|---|---|
| **LARP / LarpCity** (`larpcity/larp`) | Xbox Series X\|S | Native Win/Linux x64 process + D3D12 | Yes (native Win/Linux) | **No** | **No** | DX12 Ultimate (RTX 20+ / RX 6000+ / Arc) |
| **Clancy** (`ka1qux/clancy-larp`) | Xbox Series X\|S | Native Win x64 (`clancy-loader`) + D3D12 | Yes (native Win) | **No** | **No** | DX12 Ultimate + ≥ 8 GB VRAM + 32 GB RAM |
| **SHADDER** (`shadder6/SHADDER`) | Xbox Series X\|S | Native Win x64 (`larp` fork) + D3D12 | Yes (native Win) | **No** | **No** | DX12 Ultimate + ≥ 6–8 GB VRAM |
| **AMER** (`MorizBrasco/AMER`) | Xbox Series X\|S | Native Win x64 (`larp`-family runtime) | Yes (native Win) | **No** | **No** | DX12 Ultimate (RTX / RDNA2+) |
| **LNX-xsp** (`Linox-IDK/LNX-xsp`) | Xbox Series X\|S | Native Win x64 Rust (`Gimzzy Larp` fork) | Yes (native Win) | **No** | **No** | RTX 20+ explicitly; GTX rejected |
| **Darner** (`TrustNo1/Darner`) | Xbox Series X\|S | Native Win x64 Rust + D3D12 | Yes (native Win) | **No** | **No** | DX12 Ultimate |
| **shadPS4 & shadps4_web** | PlayStation 4 | Native C++ Vulkan / Browser `wasm64` + WebGPU | **No** (PS4 only) | **Yes** (`shadps4_web`) | Partial (PS4 simple titles, <5 FPS) | Vulkan 1.3 (native) / WebGPU (web) |
| **XWine1 / WinDurango** | Xbox One (Durango) | Native Win x64 DLL shims (`D3D11.x` / WinRT) | **No** (Xbox One ERA) | **No** | N/A (not Series S) | D3D11/12 host GPU |
| **Xenia / xemu** | Xbox 360 / Orig. Xbox | Native CPU JIT/HLE + D3D12/Vulkan/OpenGL | **No** (Wrong gens) | **No** | Partial (Xbox/360 only) | Vulkan / D3D12 / OGL |

---

## Detailed Project-by-Project Audit

### 1. LARP / LarpCity / Clancy / LNX-xsp (Xbox Series Compatibility Layers)
- **Source Links**:
  - [`github.com/larpcity/larp`](https://github.com/larpcity/larp) (e.g. `apps/larp/src/run.rs`, `crates/larp-game/src/lib.rs` referenced in [Issue #743](https://github.com/larpcity/larp/issues/743))
  - [`github.com/ka1qux/clancy-larp`](https://github.com/ka1qux/clancy-larp) (crates: `clancy-loader`, `clancy-hle`, `clancy-gpu`, `clancy-shader`, `clancy-formats`, `clancy-game`)
  - [`github.com/Linox-IDK/LNX-xsp`](https://github.com/Linox-IDK/LNX-xsp)
- **How It Actually Works**:
  - Not a CPU emulator and not a browser app. `clancy-loader` maps the user-supplied `game_scarlett_master.exe` (verified via BLAKE3 hash `b99f876b74d4a77f03af5f878223b27bd647b5c35a79d5decd9f716504239e93` in `crates/larp-game/src/lib.rs`) directly into the Windows x64 process.
  - `clancy-hle` answers Xbox GDK/system calls; `clancy-gpu` translates `D3D12.X` command streams into Windows Direct3D 12 (Agility SDK 1.620.2); `clancy-shader` converts Xbox DXBC/DXIL + precompiled GFX10 shaders into host DXIL.
- **Hardware & Browser Verdict**:
  - `ka1qux/clancy-larp` README explicitly states: *"NVIDIA GeForce GTX cards (all of them, GTX 16 included) are not supported. Older cards (RX 400/500/5000) cannot run the game: it uses mesh shaders."* Also requires **32 GB RAM** (24–30 GB process commit).
  - `LNX-xsp` README explicitly states: *"GTX cards (1050, 1060, 1660 and others) are not supported: they have no hardware ray tracing or mesh shaders, so crashes, black screens or very low FPS are expected there."*
  - **Cannot run in WebGPU** because `clancy-gpu`/`clancy-shader` rely on native Windows `VirtualAlloc` address mapping, D3D12 Agility SDK, Mesh Shaders, DXR 1.1, and DXIL.
  - **Reusable Components (Conceptual Only)**: Rust HLE knowledge in `clancy-hle` and container parsers in `clancy-formats` (license: GPL-3.0-or-later) could theoretically be studied for metadata inspection, not for running the game in a browser on an 840M.

### 2. SHADDER (`github.com/shadder6/SHADDER`)
- **Source Links**: [`github.com/shadder6/SHADDER`](https://github.com/shadder6/SHADDER), [`SHADDER Releases`](https://github.com/shadder6/SHADDER/releases), [`actiVIty Benchmark Log`](https://activity.wtf/builds/shadder).
- **How It Actually Works**:
  - Built in Rust (`cargo build --release -p larp` → `shadder-v10-engine.exe`) + C# WPF launcher (`shadder-launcher/build-launcher.ps1`), forked from `larp-dilih` / `larpcity`, incorporating contributions from `MorizBrasco (AMER)` and `Dagorhir` replacement shaders.
  - Uses native Windows D3D12, `libdeflate 1.27` DirectStorage decompression, AVX2 spatial audio DSP, NVIDIA 1 GB/2 GB shader heap driver profile (`nvprofile`), and DLSS/XeSS/FSR3.1.6 upscaling.
- **Benchmark Evidence**:
  - On an **RTX 5050 Laptop 8 GB + Ryzen 7 260 + 31 GB RAM** at Series S profile (1280×720 render, lowest RT), SHADDER v9.0 achieved **21.6 FPS** in the open world ([actiVIty](https://activity.wtf/builds/shadder)).
- **Browser / 840M Verdict**: **Unsuitable.** Native Windows D3D12 Ultimate only; even a 6 GB preset (`1950 MB` stream budget + `304 MB` card slabs) far exceeds the 840M's 2 GB DDR3 and lacks Mesh Shaders/DXR.

### 3. AMER (`MorizBrasco/AMER`)
- **Evidence**: Credited across [`SHADDER v11.5` release notes](https://github.com/shadder6/SHADDER/releases) alongside `LarpCity`, `Clancy`, and `Dagorhir` as an upstream native `larp`-lineage Xbox Series compatibility effort for Windows D3D12.
- **Browser / 840M Verdict**: **Unsuitable.** Same fundamental architecture as `LARP`/`SHADDER`—native x64 PE mapping + D3D12 Ultimate on Windows, incompatible with WebGPU and Maxwell `GM108S`.

### 4. shadPS4 & shadps4_web (Browser Reference Architecture)
- **Source Links**: [`github.com/shadps4-emu/shadPS4`](https://github.com/shadps4-emu/shadPS4), [`github.com/Shubin123/shadps4_web`](https://github.com/Shubin123/shadps4_web) (`web/shadps4_runner.js`, `web/gpu_presenter.js`, `web/server.cjs`).
- **Why It Matters**: This is the **only verified real-world example** of a modern x86-64 console HLE compatibility layer compiled to WebAssembly (`wasm64` + `SharedArrayBuffer`) and rendering via **WebGPU + WGSL** in a browser!
- **Observed Limitations in Source Code**:
  - Targets **PlayStation 4 (Orbis / PM4)**, NOT Xbox Series S (`Scarlett` / `D3D12.X`).
  - Uses an **x86-64 interpreter** (`int, x87, SSE4, AVX`), explicitly noted as *"very slow (the CPU side is interpreted)"*.
  - WebGPU shader recompiler explicitly lacks **geometry shaders, tessellation stages, and MSAA**—and WebGPU has no Mesh Shaders or Ray Tracing.
  - `shadps4_runner.js` **skips files over 1 GB** because browser memory holds files in RAM.
- **Reusable Ideas**: The `COOP/COEP` service worker (`coi-serviceworker.js`), WebGPU/WebGL2 presenter fallback (`gpu_presenter.js`), and `wasm64` Emscripten toolchain pattern—though unusable for GTA VI Series S on an 840M.

### 5. XWine1 & WinDurango (Xbox One Translation Layers)
- **Source Links**: [`github.com/xwine1`](https://github.com/xwine1) (`SlimEra`, `XDLCompiler`, `XboxAudio2`, `dxvk_x`, `vkd3d-proton`), [`github.com/WinDurango/WinDurango`](https://github.com/WinDurango/WinDurango) (`kernelx.dll`, `d3d11_x`, `winrt_x.dll`, `AcpHal.dll`).
- **Verdict**: Target **Xbox One (Durango / ERA OS / D3D11.x)** on native Windows via Microsoft Detours DLL shims. Cannot execute Xbox Series S `D3D12.X` Scarlett executables and cannot run in a browser.

### 6. xemu & Xenia
- **Source Links**: [`github.com/xemu-project/xemu`](https://github.com/xemu-project/xemu), [`github.com/xenia-project/xenia`](https://github.com/xenia-project/xenia).
- **Verdict**: Original Xbox (32-bit x86 / NV2A) and Xbox 360 (PowerPC / Xenos) emulators. Completely different console architectures; irrelevant to Xbox Series S `Zen 2 / RDNA 2 / D3D12.X`.

---

## Three-Category Feasibility Breakdown (Open-Source Reuse)

### Technically Feasible and Implementable
- Reusing `shadps4_web`'s browser shell (`coi-serviceworker.js`, `gpu_presenter.js` WebGPU→WebGL2→2D fallback) for browser-native Wasm + WebGPU applications.
- Inspecting `clancy-formats` / `larp` metadata logic (read-only PE32+ / `MicrosoftGame.config` parsing) to validate user-provided directories.

### Theoretically Possible but Requiring Extensive Development
- Porting `clancy-hle` / `XboxAudio2` C++/Rust HLE stubs to `wasm64` + Web Workers + WebAudio.

### Impractical Under Current Hardware or Browser Limitations
- Adapting `SHADDER`, `AMER`, `LARP`, `Clancy`, or `Darner` to WebGPU or to run on an NVIDIA GeForce 840M (`GM108S`).
