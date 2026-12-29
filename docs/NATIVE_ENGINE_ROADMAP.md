## r210 — Optional C++ render DSP checkpoint

[Roadmap MTA · IT/EN](MTA_ROADMAP_IT_EN.md)

Native Settings now select the current engine (default) or verified experimental C++ DSP. Input gain, stereo track mix/balance and master gain/fades run through compiled C++ when selected. Device playback transport is still current; `native_transport_ready=false` and `native_host_ready=false`. Shared FFmpeg/Pedalboard stages remain. See [CPP_AUDIO_ENGINE_CHECKPOINT_R210.md](CPP_AUDIO_ENGINE_CHECKPOINT_R210.md) for scope, limits, tests and continuation steps. The current master renderer supports offline VST3 inserts; older notes below describe historical limitations.

## 0.3.0-r179 (uncommitted)

- AI Arranger / Remix authenticated preflight diagnostics for missing chord and section context; no fake inference readiness.
- Native C++20 sample-accurate block gain ramp for click-free mixer automation, with fail-before-write input validation.
- Preserve all r176-r178 changes and native_host_ready=false until production realtime integration.

## r178

Added native_mix_matrix.hpp, an experimental C++20 multiroute PCM mixer with gain/mute and fail-closed finite sample checks. Not connected to production realtime playback.

## r177

Added experimental multiroute VST3 delay compensation processor with static scratch and preallocated delay lines. Not yet wired to production realtime callback. `native_host_ready=false`.

## 0.3.0-r172 — Experimental C++ PDC planning (not realtime-enabled)

The C++20 `vst3_pdc_plan.hpp` computes per-route compensation from plugin plus IPC delay, with a strict 64-route and 1,048,576-frame maximum. Disabled routes do not affect target latency. Inputs are validated before producing a usable plan; the planner is intended for the control thread, and delay lines must be configured away from the realtime callback. It does not connect VST3 processing, MIDI, automation, playback or any production audio path. `native_host_ready=false` remains mandatory. A compiled C++ regression test covers unequal latency, disabled routes and overflow.

## r151 — Experimental PCM/event worker synchronization

Worker-side `Vst3EventAudioPump` pairs native PCM blocks and bounded MIDI/automation event packets using epoch, sequence and frame count. Empty event blocks remain playable, failed delivery fails closed, and non-finite processor output is rejected. This is a test-only bridge: no Steinberg SDK MIDI queue or production playback connection is claimed; `native_host_ready=false`.

r122 experimental native C ABI to real VST3 IPC acceptance is available for tests only. Production playback remains unchanged; `native_host_ready=false`.

Experimental r121 native audio core C ABI available; VST3 realtime host remains disabled (`native_host_ready=false`).

## 0.3.0-r120 — cumulative r101–r120 native readiness gate

This release includes every uncommitted change from r65 through r100. Twenty distinct control-plane validations (quantum, channel shape, sample rate, queue sizing, lookahead, worker scheduling, quiescence, IPC handshake/version, plugin lifecycle, processing, latency, crash recovery, MIDI, automation, platforms and realtime stress) are explicitly checked in native C++ and exercised by parameterized compiled tests. Existing worker runtime now refuses an unsafe restart that could replay stale queue data. **These are acceptance checks, not proof they are all satisfied by MTA's production engine.** The actual realtime host remains disabled: `native_host_ready=false`. End-to-end IPC binding to the native callback, measured latency compensation and multi-platform tests remain open. No claim of production readiness.

## 0.3.0-r100 — native worker runtime (r88–r100)

Cumulative changes since r65 including r87. Thirteen native worker engineering increments: bounded worker configuration, lifecycle states, processor ownership, control-thread start/join, callback/IPC separation, fault latch, scheduling fairness, worker-thread backoff, fault diagnostics, immutable quantum, watchdog integration point, stop statistics and disabled readiness gate. This is an experimental control-plane worker runtime, NOT an end-to-end VST3 realtime host. `native_host_ready` remains `false`.

## r76 experimental native VST3 playout

Implemented a bounded SPSC native playout bridge header and compiled regression tests. The callback-facing API does not perform worker IO. Still require integrating native worker processing with application engine, handling adaptive block sizes and plugin latency, automation/MIDI, fault-restart/bypass and cross-platform real-time stress tests before readiness.

### r70 — Experimental interactive VST3 offline worker

`native/vst3_probe/stream_worker.py` implements `NativeVST3Worker` (persistent IPC
per plugin) and `render_stream_wav()` (bounded-memory PCM16/24/32 WAV export).
The C++ probe's `--stream-pcm <CID> <channels> <rate>` protocol exchanges
little-endian uint32 frame counts plus interleaved Float32 PCM on stdin/stdout,
1–512 frames at a time; zero frames signals graceful shutdown. This is not a
realtime callback-safe integration. A Python watchdog kills stalled workers,
rejects malformed/nonfinite replies, and leaves preexisting WAV outputs intact
on export errors. Supported sample rates: 44100, 48000, 96000; mono/stereo.
The real ADelay streaming and session acceptance tests run in Linux VST3 SDK CI.
Read `native/vst3_probe/READINESS_GATES.md` before enabling the native host.
**`native_host_ready=false` remains intentional.**

## r33 variable-length stereo offline rendering
The opt-in isolated native adapter accepts 1–1,048,576 mono or stereo frames, 48 kHz interleaved float32, retaining VST3 processor state across all 512-sample blocks and processing the final partial block. Each insert executes in a separate subprocess. This is not a realtime playback interface; MIDI and automation routing, plugin latency alignment and extended format negotiation are not yet integrated with this chain.

# Native host status / Stato host nativo

The r300 audio_core is a separate tested C++20 PCM meter, **not a VST3 host**.
The existing Pedalboard VST3 path still renders offline. No original plug-in GUI, realtime MIDI, latency compensation or VST3 Master support is claimed.

Linux CI targets Debian/Ubuntu `.deb` and RedHat/Fedora `.rpm`, x86_64 and arm64, using native runners. Dependencies and package installation must be validated on supported target distros; CI packaging alone is not certification.

For a full host: isolate untrusted plug-in processes; design the audio callback scheduler and IPC; implement Steinberg VST3 processor/controller/state/event interfaces; bridge original native editor windows; add PDC, parameter automation and track/Master integration; prove crash recovery; run native integration tests with real VST3s.

No bulk Python-to-C++ rewrite has been performed: prioritize profiling before moving hot paths, and keep FastAPI/web/mobile behavior stable.

---

Il modulo C++20 implementa solamente il calcolo peak/RMS PCM con fallback Python. Non è ancora un host VST3 nativo. Il rendering VST3 resta su Pedalboard e l'audio in tempo reale richiede una fase successiva. I pacchetti Linux sono configurati in CI ma da convalidare su distribuzioni reali.

### r87: Native control-plane contracts (not yet realtime-ready)

The native worker contracts now cover negotiated block shape, session epochs,
frame deadlines, latency budgets, dry fallback ramps, bounded MIDI/automation
packets, worker fault gating and output validation. These have C++20 tests,
but must still be wired to native engine transport and a realtime-safe
VST3 worker scheduler, including real plugin automation/state validation and
Windows/macOS/Linux stress and failure recovery. Keep `native_host_ready=false`.


### r176 native C ABI
Added `mta_vst3_plan_latency`: precompute per-route VST3/IPC alignment in native C++20, no allocations, no SDK dependency. This is a control-thread API and is **not** an activated realtime plugin host. `native_host_ready=false` remains mandatory. Follow-up: delay-line allocation/graph publication and measured VST3 latency callbacks on production audio graph.


- r182: native_stereo_pan.hpp provides an experimental allocation-free stereo pan ramp; not integrated into production realtime routing.

- r183: native_peak_meter.hpp adds allocation-free peak/RMS measurements for mono/stereo PCM (not production connected).

## r186
Native planar/interleaved PCM conversion is available as an isolated tested building block for VST3 host buffers. It is not wired to production realtime callbacks; native_host_ready remains false.


### r188
Experimental allocation-free DC blocker added in `native/audio_core/native_dc_blocker.hpp`; not connected to production VST3 realtime playback. `native_host_ready=false`.
