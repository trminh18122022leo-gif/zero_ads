# StreamQuiet 6.0 — Performance Optimization & Benchmark Report (Phase 13)

**Date:** 2026-12-15  
**Status:** VERIFIED (Measured on exact target hardware)

---

## 1. Measured Hardware Environment

- **CPU:** 12th Gen Intel Core i7-12700H (14 cores / 20 logical processors)
- **RAM:** 15.7 GB usable (16 GB physical)
- **GPU:** NVIDIA GeForce RTX 3060 Laptop GPU (6 GB) + Intel Iris Xe Graphics
- **OS:** Windows 11 x64
- **Runtime:** Node.js `v24.18.0`, Electron `45.6.1`, `adblock-rs@0.13.5` (Rust `1.98.1` MSVC release build)

## 2. Optimizations Implemented

1. **Eliminated Duplicate Ghostery Engine Compilation in RAM:** P4 parsed a full Ghostery `FiltersEngine` alongside Brave Rust on every startup/refresh solely for DOM cosmetics. Brave Rust now natively handles `urlCosmeticResources()` AND `hiddenClassIdSelectors()`, eliminating the second engine's CPU & memory cost.
2. **Native Binary Deserialization Cache (`engine-cache-v1.bin`):** SHA-256 keyed by preprocessed filter lists + resource catalog checksum; reduces startup compile latency by **3.4x** (`449.2 ms` -> `131.7 ms`).
3. **Zero-Cost Generic DOM Polling on `generichide` Sites:** Brave Rust natively returns `generichide: true` for `www.youtube.com` and `music.youtube.com` (`@@||www.youtube.com^$generichide`), so `hiddenClassIdSelectors` short-circuits immediately instead of scanning thousands of generic CSS rules every 2.5s.
4. **Batched & Bounded Procedural MutationObserver:** `procedural-controller.cjs` debounces mutations (`300 ms`), caps query matches (`250` elements per operator), and bounds rule count (`100` per page).
5. **Zero-Overhead `sq-res://local/` Redirect Protocol:** Handles only matched ad redirect stubs (e.g. `ad_status.js`, `noop.js`), adding zero proxy overhead to `googlevideo.com` media streams or HTTPS page loads.

## 3. Measured Benchmarks

### A. Microbenchmark (4,000 YouTube-shaped requests, 160k+ live rules)

| Metric | Measured Value |
|---|---|
| Cold compile startup (`filter-lists-v2.json` -> Brave Rust) | **449.2 ms** |
| Warm binary-cache startup (`engine-cache-v1.bin`) | **131.7 ms** (`3.4x` speedup) |
| Matcher throughput | **21,140 req/sec** |
| Matcher latency — Mean | **0.0473 ms** |
| Matcher latency — p50 | **0.0385 ms** |
| Matcher latency — p95 | **0.0904 ms** |
| Matcher latency — p99 | **0.1446 ms** |
| Matcher latency — Max | **1.2367 ms** |
| `cosmetics(youtube watch)` mean | **0.321 ms** |
| `scriptletCallsFor(youtube watch)` mean | **0.264 ms** |
| Process RSS after single Brave Rust engine load | **170.4 MB** (`+129.6 MB` over Node baseline) |

### B. Live Electron 45.6.1 Multi-Session Telemetry (Post Brave SABR Fix)

| Metric | Before SABR Fix | After Brave SABR Fix |
|---|---|---|
| Live full compile (`compileMs`) | 396 ms | **388 ms** |
| Live Electron warm binary-cache boot (`compileMs` / total) | 158 ms / 278 ms | **85 ms / 171 ms** |
| Live Electron `onBeforeRequest` matcher mean latency (826 real requests) | 0.157 ms | **0.126 ms** |
| Live Electron `onBeforeRequest` matcher max latency | 4.43 ms | **1.72 ms** |
| YouTube SABR startup spin (`playerSeen` → playback) | 5,100–7,000 ms | **1,383–2,017 ms (>3× faster)** |
| YouTube Music `firstPlayMs` (4/4 CLEAN) | 1 timeout | **2,661–3,987 ms** |
| Matcher errors | 0 | **0** |
