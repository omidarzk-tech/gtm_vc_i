import { useCallback, useEffect, useRef, useState } from 'react';
import { FeasibilityModal } from './components/FeasibilityModal';
import { TouchControls } from './components/TouchControls';
import { gameAudio } from './game/audio';
import { ViceHeistEngine } from './game/engine';
import { runHardwareProbe } from './game/hwProbe';
import { getLevelConfig } from './game/levels';
import { HardwareProbeResult, HudSnapshot, InputState } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  highScore: 0,
  levelCash: 0,
  levelQuota: 3500,
  level: 1,
  levelName: 'DEL PERRO WARMUP',
  district: 'DEL PERRO PIER',
  radioStation: 'LOS SANTOS ROCK FM',
  wantedStars: 1,
  combo: 1,
  comboTimer: 0,
  health: 100,
  armor: 100,
  nitro: 100,
  speedMph: 0,
  getawayActive: false,
  fps: 60,
  frameMs: 16.6,
  renderScale: 1,
  events: [],
  bustedReason: '',
  cameraMode: 'CHASE',
  gpuLabel: 'WebGL2 3D',
};

export default function App() {
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ViceHeistEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [showTouch, setShowTouch] = useState(() =>
    typeof window !== 'undefined' ? 'ontouchstart' in window || navigator.maxTouchPoints > 0 : false,
  );
  const [dossierOpen, setDossierOpen] = useState(false);
  const [hwProbe, setHwProbe] = useState<HardwareProbeResult | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  const handleEngineInput = useCallback((partial: Partial<InputState>) => {
    engineRef.current?.setInput(partial);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      gameAudio.setMuted(next);
      return next;
    });
  }, []);

  // Initialize Engine (WebGL2) + live hardware probe
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;

    let engine: ViceHeistEngine | null = null;
    try {
      engine = new ViceHeistEngine(canvas, (snap) => {
        setHud(snap);
      });
      engine.setMinimapCanvas(minimapCanvasRef.current);
      engine.start();
      engineRef.current = engine;
      setEngineError(null);
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : String(err));
    }

    void runHardwareProbe().then(setHwProbe);

    return () => {
      engine?.destroy();
      engineRef.current = null;
    };
  }, []);

  // Keep minimap canvas synced when the HUD remounts phases
  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapCanvasRef.current);
  }, [hud.phase]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      if (code === 'F9') {
        e.preventDefault();
        setDossierOpen((o) => !o);
        return;
      }

      if (dossierOpen) {
        if (code === 'Escape') {
          e.preventDefault();
          setDossierOpen(false);
        }
        return;
      }

      if (code === 'KeyM') {
        toggleMute();
        return;
      }

      if (code === 'KeyV') {
        if (hud.phase === 'playing' || hud.phase === 'paused') {
          e.preventDefault();
          engineRef.current?.cycleCamera();
        }
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (hud.phase === 'playing' || hud.phase === 'paused') {
          e.preventDefault();
          engineRef.current?.togglePause();
        }
        return;
      }

      if (code === 'Enter') {
        if (hud.phase === 'title' || hud.phase === 'wasted') {
          e.preventDefault();
          engineRef.current?.startNewGame();
          return;
        }
        if (hud.phase === 'level_clear') {
          e.preventDefault();
          engineRef.current?.startNextLevel();
          return;
        }
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'KeyW' || code === 'ArrowUp') handleEngineInput({ up: true });
      if (code === 'KeyS' || code === 'ArrowDown') handleEngineInput({ down: true });
      if (code === 'KeyA' || code === 'ArrowLeft') handleEngineInput({ left: true });
      if (code === 'KeyD' || code === 'ArrowRight') handleEngineInput({ right: true });
      if (code === 'Space') handleEngineInput({ drift: true });
      if (code === 'ShiftLeft' || code === 'ShiftRight') handleEngineInput({ nitro: true });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') handleEngineInput({ up: false });
      if (code === 'KeyS' || code === 'ArrowDown') handleEngineInput({ down: false });
      if (code === 'KeyA' || code === 'ArrowLeft') handleEngineInput({ left: false });
      if (code === 'KeyD' || code === 'ArrowRight') handleEngineInput({ right: false });
      if (code === 'Space') handleEngineInput({ drift: false });
      if (code === 'ShiftLeft' || code === 'ShiftRight') handleEngineInput({ nitro: false });
    };

    const onBlur = () => {
      handleEngineInput({ up: false, down: false, left: false, right: false, drift: false, nitro: false });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [dossierOpen, handleEngineInput, hud.phase, toggleMute]);

  const quotaPct = Math.min(100, Math.round((hud.levelCash / Math.max(1, hud.levelQuota)) * 100));
  const nextLevelCfg = getLevelConfig(hud.level + 1);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      {/* Main fullscreen WebGL2 canvas (3D sunset city) */}
      <canvas ref={mainCanvasRef} className="block h-full w-full" />

      {/* WebGL2 Failure Fallback */}
      {engineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6">
          <div className="gta-panel max-w-lg rounded-2xl p-6 text-center">
            <div className="font-gta-display text-3xl tracking-wider text-rose-400">RENDERER UNAVAILABLE</div>
            <p className="mt-2 text-sm text-slate-300">
              This 3D build requires WebGL2 (hardware-accelerated in Chromium/Edge/Firefox on the GeForce 840M).
              Enable hardware acceleration or update the graphics driver, then reload.
            </p>
            <p className="mt-3 rounded bg-black/50 p-2 font-mono-hud text-[11px] text-rose-300">{engineError}</p>
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-5">
        {/* Top-Left: Radio, Heat Level & Quick Controls */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="gta-panel flex flex-wrap items-center gap-2 rounded-lg px-3 py-1.5 shadow-xl">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-gta-condensed text-xs tracking-wider text-emerald-300 uppercase">
              LVL {hud.level} · {hud.levelName}
            </span>
            <span className="hidden text-xs text-slate-500 sm:inline">|</span>
            <span className="hidden font-mono-hud text-[11px] text-slate-300 sm:inline">{hud.radioStation}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDossierOpen(true)}
              className="rounded border border-rose-500/40 bg-black/75 px-2.5 py-1 font-mono-hud text-[11px] font-bold text-rose-300 backdrop-blur-md transition hover:border-rose-400 hover:bg-rose-950/70"
            >
              [F9] FEASIBILITY LAB
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.cycleCamera()}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              className="rounded border border-sky-400/50 bg-black/75 px-2.5 py-1 font-mono-hud text-[11px] font-bold text-sky-300 backdrop-blur-md transition hover:bg-sky-950/70 disabled:opacity-40"
            >
              [V] CAM: {hud.cameraMode}
            </button>
            <button
              type="button"
              onClick={() => setShowTouch((v) => !v)}
              className={`rounded border px-2.5 py-1 font-mono-hud text-[11px] font-bold backdrop-blur-md transition ${
                showTouch
                  ? 'border-emerald-400/60 bg-emerald-950/70 text-emerald-300'
                  : 'border-white/20 bg-black/70 text-slate-300 hover:bg-white/10'
              }`}
            >
              TOUCH: {showTouch ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="rounded border border-white/20 bg-black/70 px-2.5 py-1 font-mono-hud text-[11px] font-bold text-slate-200 backdrop-blur-md hover:bg-white/10"
            >
              {muted ? 'AUDIO: OFF' : 'AUDIO: ON'}
            </button>
            {(hud.phase === 'playing' || hud.phase === 'paused') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="rounded border border-white/20 bg-black/70 px-2.5 py-1 font-mono-hud text-[11px] font-bold text-slate-200 backdrop-blur-md hover:bg-white/10"
              >
                {hud.phase === 'paused' ? 'RESUME' : 'PAUSE'}
              </button>
            )}
          </div>
        </div>

        {/* Top-Right: Cash/Score, Combo & Wanted Stars */}
        <div className="flex flex-col items-end gap-1.5 text-right">
          <div className="flex items-center gap-1 rounded-md bg-black/55 px-2.5 py-1 backdrop-blur-sm">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= hud.wantedStars && hud.phase === 'playing';
              return (
                <span
                  key={star}
                  className={`text-lg leading-none sm:text-xl ${active ? 'animate-siren-star' : 'text-slate-700'}`}
                >
                  ★
                </span>
              );
            })}
          </div>

          <div className="font-gta-display text-4xl leading-none tracking-wider text-emerald-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] sm:text-5xl">
            ${hud.score.toLocaleString()}
          </div>

          <div className="flex items-center gap-2 font-mono-hud text-[11px] text-slate-300 drop-shadow">
            {hud.combo > 1 && (
              <span className="rounded bg-amber-500/90 px-1.5 py-0.5 font-bold text-black">
                x{hud.combo.toFixed(1)} COMBO
              </span>
            )}
            <span>BEST ${hud.highScore.toLocaleString()}</span>
          </div>

          {hud.phase === 'playing' && (
            <div className="gta-panel mt-1 w-48 rounded-md p-2 sm:w-56">
              <div className="flex items-center justify-between font-mono-hud text-[10px]">
                <span className={hud.getawayActive ? 'font-bold text-yellow-300' : 'text-slate-300'}>
                  {hud.getawayActive ? 'REACH YELLOW BEACON!' : 'HEIST QUOTA'}
                </span>
                <span className="text-emerald-300">
                  ${hud.levelCash.toLocaleString()} / ${hud.levelQuota.toLocaleString()}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${hud.getawayActive ? 'bg-yellow-400' : 'bg-emerald-400'}`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating event feed */}
      {hud.phase === 'playing' && hud.events.length > 0 && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-20 flex -translate-x-1/2 flex-col items-center gap-1">
          {hud.events.map((ev) => (
            <div
              key={ev.id}
              className="rounded bg-black/75 px-3 py-0.5 font-gta-condensed text-sm tracking-wider shadow-lg backdrop-blur-sm"
              style={{ color: ev.color }}
            >
              {ev.text}
            </div>
          ))}
        </div>
      )}

      {/* Bottom-Left: GTA-style radar minimap + health / armor / nitro bars */}
      <div
        className={`pointer-events-none fixed bottom-3 left-3 z-20 transition-opacity sm:bottom-5 sm:left-5 ${
          showTouch ? 'hidden sm:block sm:bottom-40' : 'block'
        }`}
      >
        <div className="overflow-hidden rounded-md border-2 border-white/30 bg-black/85 shadow-2xl">
          <canvas ref={minimapCanvasRef} width={196} height={122} className="block h-[106px] w-[172px] sm:h-[122px] sm:w-[196px]" />
          <div className="grid grid-cols-3 gap-1 bg-black/95 p-1.5">
            <div>
              <div className="h-2 w-full overflow-hidden rounded-xs bg-emerald-950">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${hud.health}%` }} />
              </div>
            </div>
            <div>
              <div className="h-2 w-full overflow-hidden rounded-xs bg-sky-950">
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${hud.armor}%` }} />
              </div>
            </div>
            <div>
              <div className="h-2 w-full overflow-hidden rounded-xs bg-amber-950">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${hud.nitro}%` }} />
              </div>
            </div>
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between px-0.5 font-mono-hud text-[10px] text-slate-300 drop-shadow">
          <span>{hud.district}</span>
          <span>
            {hud.speedMph} MPH · {hud.fps} FPS
          </span>
        </div>
      </div>

      {/* Bottom-Right desktop hint + live renderer telemetry */}
      {!showTouch && hud.phase === 'playing' && (
        <div className="pointer-events-none fixed bottom-4 right-5 z-20 hidden rounded-lg border border-white/10 bg-black/65 px-3 py-2 font-mono-hud text-[11px] text-slate-300 backdrop-blur-md md:block">
          <div>
            <span className="text-white">WASD/Arrows</span> Drive · <span className="text-amber-300">Space</span> Drift ·{' '}
            <span className="text-cyan-300">Shift</span> Nitro · <span className="text-sky-300">V</span> Camera
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            WebGL2 3D · ACES · Shadow Map · Wet Reflections · Bloom · {hud.renderScale.toFixed(2)}x ({hud.frameMs} ms)
          </div>
        </div>
      )}

      {/* Touch Controls Overlay */}
      {showTouch && hud.phase === 'playing' && <TouchControls onInput={handleEngineInput} />}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-black/90 via-black/55 to-black/70 p-4">
          <div className="gta-panel max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 shadow-2xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-0.5 font-mono-hud text-xs font-bold text-emerald-300">
                WEBGL2 3D · SUNSET BUILD
              </span>
              <span className="font-mono-hud text-xs text-slate-400">
                i5-4210U / GEFORCE 840M TARGET · ≤ 1280×720
              </span>
            </div>

            <h1 className="mt-3 font-gta-display text-5xl tracking-wider text-white sm:text-6xl">
              VICE <span className="text-emerald-400">HEIST</span> <span className="text-amber-400">V</span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Tear through Del Perro, Vinewood and Downtown Pillbox in a stylized GTA V-inspired street heist. Drive a
              high-poly blue Peykan with clear-coat paint along wet, mirror-like asphalt at sunset, drift past
              pedestrians and LSPD interceptors, grab cash drops for combo multipliers and reach the yellow Getaway
              Beacon as each level escalates.
            </p>

            <div className="mt-4 rounded-lg border border-white/10 bg-black/45 p-3 text-xs text-slate-300">
              <div className="font-gta-condensed text-sm tracking-wider text-amber-300 uppercase">
                3D Sunset Render Pipeline (WebGL2)
              </div>
              <div className="mt-1.5 grid grid-cols-1 gap-1 text-[11px] leading-relaxed text-slate-300 sm:grid-cols-2">
                <div>• Procedural asphalt / sand textures + lane markings</div>
                <div>• Rock crack normal maps + lit building windows</div>
                <div>• Wet puddles vs. dry roughness + planar reflections</div>
                <div>• Low sunset sun with soft PCF directional shadows</div>
                <div>• Blue Peykan clear coat, chrome trim & emissive lamps</div>
                <div>• Volumetric fog, mountain ridge & god rays</div>
                <div>• Emissive nitro flames with HDR bloom</div>
                <div>• ACES filmic tone mapping + car-locked motion blur</div>
                <div>• Sandy beach ring around the city + 28 pedestrians</div>
                <div>• 3 camera modes: CHASE / LOW / TOP (press V)</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-black/45 p-3 text-xs text-slate-300">
                <div className="font-gta-condensed text-sm tracking-wider text-emerald-300 uppercase">
                  Keyboard Controls
                </div>
                <div className="mt-1.5 space-y-1 font-mono-hud text-[11px]">
                  <div><span className="text-white">W / A / S / D</span> or <span className="text-white">Arrows</span> — Drive &amp; Steer</div>
                  <div><span className="text-amber-300">SPACE</span> — Handbrake Drift (Combo $)</div>
                  <div><span className="text-cyan-300">SHIFT</span> — Nitro Boost (Smash Cruisers)</div>
                  <div><span className="text-sky-300">V</span> — Camera · <span className="text-slate-300">P / ESC</span> — Pause</div>
                  <div><span className="text-rose-300">F9</span> — Console &amp; 840M Feasibility Lab</div>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/45 p-3 text-xs text-slate-300">
                <div className="font-gta-condensed text-sm tracking-wider text-amber-300 uppercase">
                  Touch &amp; GPU Status
                </div>
                <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                  <div>• On-screen Steer, Drift, Nitro, Brake &amp; Gas pads ready</div>
                  <div>• High Score: <span className="font-mono-hud font-bold text-emerald-300">${hud.highScore.toLocaleString()}</span></div>
                  <div className="truncate">• GPU: <span className="font-mono-hud text-sky-300">{hud.gpuLabel}</span></div>
                  <div>
                    • Console / 840M Investigation Verdict:{' '}
                    <span className="font-mono-hud font-bold text-rose-400">Grade D (F9)</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="flex-1 rounded-xl bg-emerald-500 px-6 py-3.5 font-gta-display text-2xl tracking-wider text-black shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.99]"
              >
                START HEIST [ENTER]
              </button>
              <button
                type="button"
                onClick={() => setDossierOpen(true)}
                className="rounded-xl border border-rose-500/50 bg-rose-950/50 px-5 py-3.5 font-gta-condensed text-base tracking-wider text-rose-200 transition hover:bg-rose-900/60"
              >
                [F9] CONSOLE &amp; 840M REPORT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL CLEAR / MISSION PASSED */}
      {hud.phase === 'level_clear' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="gta-panel w-full max-w-lg rounded-2xl border-amber-400/50 p-7 text-center shadow-2xl">
            <div className="font-gta-display text-5xl tracking-wider text-amber-400 drop-shadow">MISSION PASSED!</div>
            <div className="mt-1 font-gta-condensed text-lg tracking-wider text-emerald-300 uppercase">
              LEVEL {hud.level} COMPLETE · +${getLevelConfig(hud.level).bonusScore.toLocaleString()} BONUS
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/50 p-4 font-mono-hud text-xs">
              <div>
                <div className="text-slate-400">TOTAL SCORE</div>
                <div className="mt-1 text-lg font-bold text-emerald-400">${hud.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-slate-400">NEXT HEAT LEVEL</div>
                <div className="mt-1 text-lg font-bold text-amber-300">LVL {hud.level + 1}</div>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
              <strong>Escalation Alert:</strong> Next district is <strong>{nextLevelCfg.name}</strong> (Quota $
              {nextLevelCfg.quota.toLocaleString()}, up to {nextLevelCfg.maxWanted}★ Wanted, {nextLevelCfg.maxPolice}{' '}
              police units
              {nextLevelCfg.chopperCount > 0 ? `, ${nextLevelCfg.chopperCount} Chopper Searchlight(s)` : ''}
              {nextLevelCfg.roadblockCount > 0 ? `, ${nextLevelCfg.roadblockCount} Roadblocks` : ''}).
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startNextLevel()}
              className="mt-6 w-full rounded-xl bg-amber-400 px-6 py-3.5 font-gta-display text-2xl tracking-wider text-black transition hover:bg-amber-300"
            >
              NEXT LEVEL [ENTER]
            </button>
          </div>
        </div>
      )}

      {/* WASTED / BUSTED */}
      {hud.phase === 'wasted' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-rose-950/65 p-4 backdrop-blur-sm">
          <div className="gta-panel w-full max-w-md rounded-2xl border-rose-500/60 p-7 text-center shadow-2xl">
            <div className="font-gta-display text-6xl tracking-widest text-rose-500 drop-shadow-[0_4px_12px_rgba(244,63,94,0.6)]">
              {hud.bustedReason.startsWith('BUSTED') ? 'BUSTED' : 'WASTED'}
            </div>
            <p className="mt-1 font-mono-hud text-xs text-rose-200">{hud.bustedReason}</p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/55 p-3 font-mono-hud text-xs">
              <div>
                <div className="text-[10px] text-slate-400">FINAL SCORE</div>
                <div className="mt-1 font-bold text-emerald-400">${hud.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">HIGH SCORE</div>
                <div className="mt-1 font-bold text-amber-300">${hud.highScore.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">LEVEL</div>
                <div className="mt-1 font-bold text-white">{hud.level}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="mt-6 w-full rounded-xl bg-rose-500 px-6 py-3.5 font-gta-display text-2xl tracking-wider text-white transition hover:bg-rose-400"
            >
              RUN IT BACK [ENTER]
            </button>
          </div>
        </div>
      )}

      {/* PAUSED */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="gta-panel w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl">
            <h2 className="font-gta-display text-4xl tracking-wider text-white">PAUSED</h2>
            <p className="mt-1 font-mono-hud text-xs text-slate-400">
              LVL {hud.level} · {hud.levelName} · CAM {hud.cameraMode}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="rounded-xl bg-emerald-500 py-2.5 font-gta-display text-xl tracking-wider text-black hover:bg-emerald-400"
              >
                RESUME HEIST
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCamera()}
                className="rounded-xl border border-sky-400/40 bg-sky-950/50 py-2.5 font-gta-condensed text-sm tracking-wider text-sky-200 hover:bg-sky-900/60"
              >
                SWITCH CAMERA [V] — {hud.cameraMode}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="rounded-xl border border-white/20 bg-white/10 py-2.5 font-gta-condensed text-sm tracking-wider text-white hover:bg-white/20"
              >
                RESTART FROM LEVEL 1
              </button>
              <button
                type="button"
                onClick={() => setDossierOpen(true)}
                className="rounded-xl border border-rose-500/40 bg-rose-950/50 py-2.5 font-gta-condensed text-sm tracking-wider text-rose-200 hover:bg-rose-900/60"
              >
                OPEN FEASIBILITY LAB [F9]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feasibility & hardware probe modal */}
      <FeasibilityModal open={dossierOpen} onClose={() => setDossierOpen(false)} probe={hwProbe} />
    </div>
  );
}
