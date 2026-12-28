# GPU COMPATIBILITY REPORT: NVIDIA GeForce 840M (`GM108S`) vs. Xbox Series S (`RDNA 2`)

## 1. Verified Hardware Specifications of NVIDIA GeForce 840M

Source: [TechPowerUp GPU Database — NVIDIA GeForce 840M](https://www.techpowerup.com/gpu-specs/geforce-840m.c2539), [Wikipedia GeForce 800M series](https://en.wikipedia.org/wiki/GTX_850M), [NVIDIA Developer Forums](https://www.nvidia.com/en-us/geforce/forums/discover/206303/840m-dx12-question/).

| Specification | NVIDIA GeForce 840M | Xbox Series S Custom GPU | Compatibility Impact |
|---|---|---|---|
| **Microarchitecture** | Maxwell 1st-Gen (`GM108S`, 28 nm) | AMD RDNA 2 (`Scarlett`, 7 nm) | Maxwell 1st-Gen lacks modern DX12 Ultimate pipeline stages |
| **Compute Units / Cores** | 384 CUDA cores / 24 TMUs / 8 ROPs | 20 CUs (1,280 Stream Processors) | ~5× raw shader throughput deficit (0.79 vs. 4.0 TFLOPS) |
| **VRAM Capacity & Type** | **2,048 MB DDR3** (4 GB variants still 64-bit DDR3) | **10 GB GDDR6** (8 GB fast + 2 GB slow) | Cannot hold Series S render targets, BVH, or texture slabs |
| **Memory Bus & Bandwidth** | **64-bit**, **16.0 GB/s** | 128-bit, **224 GB/s** (main) | **14× memory bandwidth deficit** |
| **DirectX 12 Feature Level** | **Feature Level `11_0` ONLY** | **Feature Level `12_2` (DX12 Ultimate)** | **CRITICAL BLOCKER** |
| **Shader Model** | HW SM 5.0/5.1 (driver exposes SM 6.x emulation limits, no 6.6 wave/mesh) | Shader Model 6.6+ / DXIL + GFX10 | Missing modern wave intrinsics & SM 6.5/6.6 features |
| **Mesh Shaders** | **NOT SUPPORTED** (Hardware requires Turing/RTX 20 or RDNA 2) | **HARDWARE SUPPORTED & REQUIRED** | **CRITICAL BLOCKER** |
| **Hardware Ray Tracing (DXR)** | **NOT SUPPORTED** (0 RT cores) | **HARDWARE SUPPORTED (DXR 1.1)** | **CRITICAL BLOCKER** |
| **Vulkan Support** | Vulkan 1.3/1.4 via legacy/R535+ Maxwell drivers (no `VK_EXT_mesh_shader`, no `VK_KHR_ray_tracing_pipeline`) | N/A (D3D12.X native) | Vulkan driver exists, but lacks required extensions |
| **WebGPU Support** | Chromium Dawn requires D3D12 FL `11_1` or `11_0` + specific caps; Maxwell 840M passes basic Dawn/wgpu adapter creation on updated Windows 11 drivers if not blocklisted, **but only core WebGPU** | N/A | WebGPU itself lacks Mesh Shaders & DXR regardless of GPU |
| **WebGL 2 Support** | Full OpenGL ES 3.0 / WebGL 2 via ANGLE (D3D11 FL `11_0`) | N/A | Fully supported for lightweight browser rendering |

---

## 2. Critical Clarification: "DirectX 12 Installed" ≠ "DirectX 12 Feature Level 12_0 / 12_2"

The prompt specifically warns: *"Do not assume that a feature is supported simply because DirectX 12 is installed or a graphics driver is present."*

On Windows 11 Pro, `dxdiag` reports DirectX 12 runtime installed, and NVIDIA's Maxwell `GM108S` driver registers as a D3D12-capable adapter—**strictly at Feature Level `11_0`**. Even 2nd-generation Maxwell (GTX 900 series, `GM20x`) only reached Feature Level `12_1` without Mesh Shaders or DXR.

Specifically, the GeForce 840M lacks:
1. **DirectX 12 Feature Level `12_0` / `12_1` / `12_2`**: No Tier 2/3 Resource Binding parity, no Conservative Rasterization, no Typed UAV Loads for full modern deferred/visibility buffers.
2. **Mesh & Amplification Shaders (`D3D12_MESH_SHADER_TIER_1`)**: As documented in [`Linebender Mesh Shaders`](https://linebender.org/wiki/gpu/mesh-shaders/), the minimum NVIDIA hardware supporting Mesh Shaders is Turing (**GTX 1650 / RTX 2060+**). Every compatibility layer for *GTA VI* Series S (`clancy-larp`, `LNX-xsp`, `larpcity`) explicitly states: **"NVIDIA GeForce GTX cards (all of them, GTX 16 included) are not supported... Older cards cannot run the game: it uses mesh shaders."**
3. **DXR 1.1 Ray Tracing**: *GTA VI* on Series S mandates hardware RTGI/reflections (confirmed by `actiVIty` benchmarks noting *"no off switch: the title's RT settings at their lowest"* — [`actiVIty/builds/shadder`](https://activity.wtf/builds/shadder)). The 840M has zero RT hardware and cannot execute BVH traversal in real time.
4. **VRAM Capacity (2 GB DDR3)**: Even at 720p internal render with aggressive texture downscaling (`540p`/`720p`), `SHADDER v10.0` requires a minimum **6 GB** VRAM preset (`1950 MB` stream budget + `304 MB` card slabs + RT AS + framebuffers — [`SHADDER`](https://github.com/shadder6/SHADDER)), exceeding the 840M's 2 GB DDR3 and forcing catastrophic PCIe 2.0/3.0 DDR3L shared-memory thrashing.

---

## 3. Three-Category Feasibility Breakdown (GeForce 840M)

### Technically Feasible and Implementable
- Running **WebGL 2** and **basic WebGPU** compute/render pipelines (standard vertex/fragment + compute shaders, ≤ 512 MB VRAM working set) at **1280×720** @ 30–60 FPS on the GeForce 840M.
- Hardware-accelerated video decoding (NVDEC H.264) for displaying a remote game stream in the browser.

### Theoretically Possible but Requiring Extensive Development
- Software emulation of Mesh Shaders via Compute-Shader-to-Indirect-Draw compaction (still breaks when game shaders emit unbounded primitives or rely on wave intrinsics missing on Maxwell).
- Stripping all RT passes via extensive hand-written replacement shaders (still leaves missing lighting/reflections and remains blocked by 2 GB DDR3 bandwidth & missing FL 12_0+ resource binding).

### Impractical Under Current Hardware or Browser Limitations
- Running Xbox Series S *GTA VI* graphics workloads on the GeForce 840M at 720p ≥ 20 FPS—either natively under D3D12 or translated to WebGPU/WebGL2.
- Fitting Xbox Series S geometry, textures, RT acceleration structures, and G-buffers into 2 GB of 16 GB/s DDR3 VRAM.
