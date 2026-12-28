# XBOX SERIES S COMPATIBILITY REPORT

## 1. Xbox Series S Hardware & System Architecture

Based on official Microsoft Xbox Series S technical specifications ([Xbox.com](https://www.xbox.com/en-US/consoles/xbox-series-s#specs), [OC3D](https://overclock3d.net/news/misc/microsoft-reveals-the-xbox-series-s-hardware-specifications/)):

| Subsystem | Xbox Series S | Target PC (i5-4210U / 840M) | Architectural Implication |
|---|---|---|---|
| **CPU** | 8× Custom AMD Zen 2 @ 3.6 GHz (3.4 GHz w/ SMT, 16 threads) | 2× Intel Haswell @ 1.7–2.7 GHz (4 threads) | 4× fewer physical cores, ~1/6th sustained multi-thread throughput; lacks Zen 2 `CLZERO` (requiring exception trapping/patching in layers like [`clancy-larp`](https://github.com/ka1qux/clancy-larp)) |
| **Instruction Set** | x86-64 (SSE4.2, AVX2, BMI2, CLZERO, RDTSCP) | x86-64 (SSE4.2, AVX2, BMI2) | Same base ISA for native Windows execution, **useless inside a browser** where raw x86-64 machine code cannot execute natively |
| **GPU** | Custom AMD RDNA 2, 20 CUs @ 1.565 GHz (4.0 TFLOPS) | NVIDIA Maxwell `GM108S`, 384 cores @ 1.03–1.12 GHz (0.79 TFLOPS) | ~5× raw FP32 gap; RDNA 2 supports full D3D12 Ultimate (`12_2`); GM108S is capped at FL `11_0` |
| **Memory Pool** | 10 GB GDDR6 unified (8 GB @ 224 GB/s + 2 GB @ 56 GB/s) | 8 GB DDR3L system (25.6 GB/s) + 2 GB DDR3 VRAM (16 GB/s) | Non-unified NUMA-like split in PC; 14× lower GPU memory bandwidth on 840M |
| **Storage / I/O** | Custom PCIe 4.0 NVMe + Hardware BCPack/zlib decompression (4.8 GB/s) | SATA HDD/SSD + CPU decompression | Heavy CPU decompression overhead on 2-core i5-4210U |
| **OS / Kernel** | Xbox Scarlett Gaming OS (Era / TitleOS hypervisor + Microsoft GDK) | Windows 11 Pro 64-bit / Browser Sandbox | Console uses custom syscalls, `XMemAlloc`, `D3D12.X`, `XboxAudio2` (XMA2) |

---

## 2. Executable Code & Asset Format Analysis

- **Executable Format**: Xbox Series X|S titles ship in encrypted XVC/XVD containers (`MicrosoftGame.config` + PE32+ x86-64 binary such as `game_scarlett_master.exe`, as documented in [`larpcity/larp#743`](https://github.com/larpcity/larp/issues/743) and [`ka1qux/clancy-larp`](https://github.com/ka1qux/clancy-larp)).
- **Graphics API**: Direct3D 12.X (`d3d12_xs.dll` / GDK Scarlett extensions) issuing low-level command streams and precompiled AMD **GFX10 (RDNA 2)** shader microcode alongside DXBC/DXIL containers.
- **Why Native Windows Translation Works (on High-End GPUs) vs. Why Browser Fails**:
  - On native Windows x64, layers like `clancy-larp` map `game_scarlett_master.exe` directly into the Windows process address space (`clancy-loader`) and translate `D3D12.X` → host `D3D12` (Agility SDK) + `DXIL`.
  - In a **web browser**, the sandbox forbids mapping raw PE32+ x86-64 binaries as executable pages (`W^X` / no arbitrary `VirtualAlloc` + `PAGE_EXECUTE_READWRITE` for untrusted guest binaries, and Wasm is a Harvard-architecture sandbox). Executing console code in a browser forces either an **x86-64 software interpreter** or a **dynamic Wasm translator**.

---

## 3. Three-Category Feasibility Breakdown (Xbox Series S Compatibility)

### Technically Feasible and Implementable
- Inspecting unpacked Xbox Series metadata (`MicrosoftGame.config`, PE32+ headers, import tables) in JavaScript/Wasm via the browser File System Access API.
- HLE shimming of basic non-GPU Win32/GDK filesystem, clock, and controller input stubs in C++/Rust compiled to WebAssembly.

### Theoretically Possible but Requiring Extensive Development
- Full x86-64 user-mode CPU interpreter or JIT-to-Wasm compiler handling AVX2/BMI2, Windows TLS/SEH, and Xbox `CLZERO` memory-zeroing loops in `wasm64`.
- Software reimplementation of `XboxAudio2` / XMA2 decoding and `libdeflate` / BCPack texture streaming in Web Workers.

### Impractical Under Current Hardware or Browser Limitations
- Running `game_scarlett_master.exe` at playable frame rates via a Wasm x86-64 interpreter on an Intel Core i5-4210U (2 cores / 4 threads). Even PS4 titles in `shadps4_web` are described by their author as *"very slow (the CPU side is interpreted)"* ([shadps4_web README](https://github.com/Shubin123/shadps4_web)).
- Translating Xbox Series S **GFX10 / D3D12.X** command streams (which mandate **Mesh Shaders**, **DXR 1.1 Ray Tracing**, and **Enhanced Barriers**) to run on an NVIDIA GeForce 840M (`GM108S`), which lacks all three hardware subsystems.
- Committing 24–30 GB of virtual memory required by unpacked Series S sessions ([clancy-larp Requirements](https://github.com/ka1qux/clancy-larp#requirements)) inside a browser tab on an 8 GB RAM Windows 11 laptop.
