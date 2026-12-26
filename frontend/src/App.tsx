import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  Plus,
  RotateCcw,
  Ruler,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ALLOWED_MASSES,
  ALLOWED_N1,
  buildTableBRowsForN1,
  computeMeanInertia,
  computeRunParameters,
  computeTableACalculations,
  formatStopwatch,
  generateDemoDataset,
  round3,
  sampleSimulationState,
  type AllowedMass,
  type AllowedN1,
  type SimPhase,
  type SimulationSample,
  type TableBEntry,
} from './physics/flywheelPhysics';
import { labAudio } from './scene/audio';
import { FlywheelCanvas, type CameraPreset } from './components/FlywheelCanvas';
import { VernierCaliperModal } from './components/VernierCaliperModal';
import { DataAndGraphsPanel } from './components/DataAndGraphsPanel';
import { WhiteboardPanel } from './components/WhiteboardPanel';
import { fetchDemoDataset } from './api/flywheelApi';

type ActiveTab = 'apparatus' | 'data' | 'whiteboard';

const STORAGE_KEY_A = 'flywheel_lab_table_a_v1';
const STORAGE_KEY_B = 'flywheel_lab_table_b_v1';

const DEFAULT_TABLE_A_RAW: Array<{ msrCm: number; vsc: number }> = [
  { msrCm: 2.5, vsc: 4 },
  { msrCm: 2.5, vsc: 3 },
  { msrCm: 2.5, vsc: 5 },
];

function loadInitialTableA(): Array<{ msrCm: number; vsc: number }> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_A);
    if (!raw) return DEFAULT_TABLE_A_RAW;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 3) {
      return parsed.map((row) => ({
        msrCm: Number.isFinite(Number(row.msrCm)) ? Number(row.msrCm) : 2.5,
        vsc: Number.isFinite(Number(row.vsc)) ? Number(row.vsc) : 4,
      }));
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_TABLE_A_RAW;
}

function loadInitialTableB(): TableBEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_B);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (e): e is TableBEntry =>
          ALLOWED_N1.includes(e.n1) &&
          ALLOWED_MASSES.includes(e.massG) &&
          Number.isFinite(e.n2) &&
          Number.isFinite(e.t2),
      );
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function makeIdleSample(n1: number): SimulationSample {
  return {
    phase: 'idle',
    simTimeSec: 0,
    angleRad: 0,
    angularVelocity: 0,
    unwoundTurns: 0,
    remainingTurns: n1,
    heightFallenCm: 0,
    stringDetached: false,
    postDetachDropCm: 0,
    freeRotations: 0,
    chalkCrossings: 0,
    coastElapsedSec: 0,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('apparatus');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  // Apparatus setup
  const [selectedN1, setSelectedN1] = useState<AllowedN1>(6);
  const [selectedMass, setSelectedMass] = useState<AllowedMass>(200);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(2);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [autoTriggerStopwatch, setAutoTriggerStopwatch] = useState<boolean>(true);

  // Camera state
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraRequestNonce, setCameraRequestNonce] = useState<number>(0);

  // Vernier caliper modal state
  const [caliperOpen, setCaliperOpen] = useState<boolean>(false);
  const [caliperJawCm, setCaliperJawCm] = useState<number>(2.54);

  // Observation tables
  const [rawTableA, setRawTableA] = useState<Array<{ msrCm: number; vsc: number }>>(loadInitialTableA);
  const [tableBEntries, setTableBEntries] = useState<TableBEntry[]>(loadInitialTableB);
  const [tableBFilter, setTableBFilter] = useState<AllowedN1 | 'all'>('all');

  // Simulation HUD state (throttled updates from rAF loop)
  const [phase, setPhase] = useState<SimPhase>('idle');
  const [hudUnwound, setHudUnwound] = useState<number>(0);
  const [hudCrossings, setHudCrossings] = useState<number>(0);
  const [hudFreeExact, setHudFreeExact] = useState<number>(0);
  const [stopwatchDisplaySec, setStopwatchDisplaySec] = useState<number>(0);
  const [stopwatchRunning, setStopwatchRunning] = useState<boolean>(false);
  const [cueBanner, setCueBanner] = useState<string | null>(null);
  const [recordFeedback, setRecordFeedback] = useState<string | null>(null);

  // Derived Table A & mean I
  const tableA = useMemo(() => computeTableACalculations(rawTableA), [rawTableA]);
  const meanInertiaAll = useMemo(() => {
    const allRows = ALLOWED_N1.flatMap((n1) =>
      buildTableBRowsForN1(n1, tableBEntries, tableA.radiusCm),
    );
    return computeMeanInertia(allRows);
  }, [tableBEntries, tableA.radiusCm]);

  // Refs shared directly with the Three.js render loop (zero teardown!)
  const sampleRef = useRef<SimulationSample>(makeIdleSample(selectedN1));
  const pointerFlashRef = useRef<number>(0);
  const simRunningRef = useRef<boolean>(false);
  const simTimeRef = useRef<number>(0);
  const simSpeedRef = useRef<number>(simSpeed);
  const autoTriggerRef = useRef<boolean>(autoTriggerStopwatch);
  const paramsRef = useRef(computeRunParameters(selectedMass, selectedN1, tableA.radiusCm));
  const lastCrossingRef = useRef<number>(0);
  const detachedCueFiredRef = useRef<boolean>(false);
  const stoppedCueFiredRef = useRef<boolean>(false);

  // Stopwatch independent timing refs (supports manual start/stop/reset too)
  const swRunningRef = useRef<boolean>(false);
  const swElapsedRef = useRef<number>(0);
  const swLastWallRef = useRef<number>(0);
  const cueTimerRef = useRef<number>(0);

  // Persist tables
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_A, JSON.stringify(rawTableA));
    } catch {
      // Ignore quota errors
    }
  }, [rawTableA]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_B, JSON.stringify(tableBEntries));
    } catch {
      // Ignore quota errors
    }
  }, [tableBEntries]);

  useEffect(() => {
    labAudio.setEnabled(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    simSpeedRef.current = simSpeed;
  }, [simSpeed]);

  useEffect(() => {
    autoTriggerRef.current = autoTriggerStopwatch;
  }, [autoTriggerStopwatch]);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Keyboard shortcut: 'H' collapses/expands bottom control dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showCueBanner = useCallback((text: string, durationMs = 3400) => {
    setCueBanner(text);
    window.clearTimeout(cueTimerRef.current);
    cueTimerRef.current = window.setTimeout(() => setCueBanner(null), durationMs);
  }, []);

  const requestCamera = useCallback((preset: CameraPreset) => {
    setActiveTab('apparatus');
    setCameraPreset(preset);
    setCameraRequestNonce((n) => n + 1);
  }, []);

  const handleOpenCaliper = useCallback(() => {
    setActiveTab('apparatus');
    setCaliperOpen(true);
    setCameraPreset('caliper');
    setCameraRequestNonce((n) => n + 1);
  }, []);

  const handleCloseCaliper = useCallback(() => {
    setCaliperOpen(false);
    setCameraPreset('overview');
    setCameraRequestNonce((n) => n + 1);
  }, []);

  const handleResetApparatus = useCallback(() => {
    simRunningRef.current = false;
    simTimeRef.current = 0;
    lastCrossingRef.current = 0;
    detachedCueFiredRef.current = false;
    stoppedCueFiredRef.current = false;
    paramsRef.current = computeRunParameters(selectedMass, selectedN1, tableA.radiusCm);
    sampleRef.current = makeIdleSample(selectedN1);
    pointerFlashRef.current = 0;

    setPhase('idle');
    setHudUnwound(0);
    setHudCrossings(0);
    setHudFreeExact(0);
    setCueBanner(null);

    if (autoTriggerRef.current) {
      swRunningRef.current = false;
      swElapsedRef.current = 0;
      setStopwatchRunning(false);
      setStopwatchDisplaySec(0);
    }
  }, [selectedMass, selectedN1, tableA.radiusCm]);

  // Reset apparatus smoothly whenever user selects new n1 or mass while idle/stopped
  useEffect(() => {
    if (!simRunningRef.current) {
      paramsRef.current = computeRunParameters(selectedMass, selectedN1, tableA.radiusCm);
      sampleRef.current = makeIdleSample(selectedN1);
      setPhase('idle');
      setHudUnwound(0);
      setHudCrossings(0);
      setHudFreeExact(0);
    }
  }, [selectedMass, selectedN1, tableA.radiusCm]);

  const handleReleaseMass = useCallback(() => {
    if (simRunningRef.current) return;
    setActiveTab('apparatus');
    setCaliperOpen(false);
    paramsRef.current = computeRunParameters(selectedMass, selectedN1, tableA.radiusCm);
    simTimeRef.current = 0;
    lastCrossingRef.current = 0;
    detachedCueFiredRef.current = false;
    stoppedCueFiredRef.current = false;
    simRunningRef.current = true;
    sampleRef.current = sampleSimulationState(paramsRef.current, 0, true);

    if (autoTriggerRef.current) {
      swRunningRef.current = false;
      swElapsedRef.current = 0;
      setStopwatchRunning(false);
      setStopwatchDisplaySec(0);
    }

    setPhase('falling');
    setHudUnwound(0);
    setHudCrossings(0);
    setHudFreeExact(0);
    setCueBanner('Stage 1: Mass Falling — Unwinding String');
    labAudio.playRelease();
  }, [selectedMass, selectedN1, tableA.radiusCm]);

  // Independent manual stopwatch controls
  const handleSwStart = useCallback(() => {
    if (swRunningRef.current) return;
    swRunningRef.current = true;
    swLastWallRef.current = performance.now();
    setStopwatchRunning(true);
  }, []);

  const handleSwStop = useCallback(() => {
    swRunningRef.current = false;
    setStopwatchRunning(false);
    setStopwatchDisplaySec(swElapsedRef.current);
  }, []);

  const handleSwReset = useCallback(() => {
    swRunningRef.current = false;
    swElapsedRef.current = 0;
    setStopwatchRunning(false);
    setStopwatchDisplaySec(0);
  }, []);

  // Main physics & stopwatch animation loop (decoupled from 60Hz React state!)
  useEffect(() => {
    let rafId = 0;
    let lastFrameWall = performance.now();
    let lastHudPush = 0;

    const tick = (now: number) => {
      const realDt = Math.min(0.08, Math.max(0.001, (now - lastFrameWall) / 1000));
      lastFrameWall = now;

      let shouldPushHud = false;

      if (simRunningRef.current) {
        const params = paramsRef.current;
        simTimeRef.current += realDt * simSpeedRef.current;
        const sample = sampleSimulationState(params, simTimeRef.current, true);
        sampleRef.current = sample;

        // Detect exact detachment moment (Stage 1 -> Stage 2)
        if (sample.stringDetached && !detachedCueFiredRef.current) {
          detachedCueFiredRef.current = true;
          labAudio.playDetach();
          setPhase('coasting');
          showCueBanner('String Detached — Stopwatch Started!', 4200);
          if (autoTriggerRef.current) {
            swRunningRef.current = true;
            swElapsedRef.current = sample.coastElapsedSec;
            swLastWallRef.current = now;
            setStopwatchRunning(true);
          }
          shouldPushHud = true;
        }

        // Detect each time white chalk mark passes the reference pointer
        if (sample.stringDetached && sample.chalkCrossings > lastCrossingRef.current) {
          lastCrossingRef.current = sample.chalkCrossings;
          pointerFlashRef.current = 1.0;
          labAudio.playRevolutionTick(sample.angularVelocity);
          shouldPushHud = true;
        }

        // Keep auto-triggered stopwatch synced to exact physical t2 elapsed time
        if (autoTriggerRef.current && sample.stringDetached) {
          swElapsedRef.current = sample.coastElapsedSec;
        }

        // Detect halt
        if (sample.phase === 'stopped' && !stoppedCueFiredRef.current) {
          stoppedCueFiredRef.current = true;
          simRunningRef.current = false;
          labAudio.playStop();
          setPhase('stopped');
          if (autoTriggerRef.current) {
            swRunningRef.current = false;
            swElapsedRef.current = params.t2Sec;
            setStopwatchRunning(false);
          }
          showCueBanner(
            `Flywheel Stopped — ${round3(params.n2Rev).toFixed(3)} rotations in ${round3(params.t2Sec).toFixed(3)} s`,
            5000,
          );
          shouldPushHud = true;
        }

        if (shouldPushHud || now - lastHudPush > 75) {
          lastHudPush = now;
          setHudUnwound(sample.unwoundTurns);
          setHudCrossings(sample.chalkCrossings);
          setHudFreeExact(sample.freeRotations);
          setStopwatchDisplaySec(swElapsedRef.current);
        }
      } else if (swRunningRef.current) {
        // Manual stopwatch mode when simulation isn't running or auto-trigger is off
        swElapsedRef.current += ((now - swLastWallRef.current) / 1000) * simSpeedRef.current;
        swLastWallRef.current = now;
        if (now - lastHudPush > 60) {
          lastHudPush = now;
          setStopwatchDisplaySec(swElapsedRef.current);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(cueTimerRef.current);
    };
  }, [showCueBanner]);

  // Log completed or coasting run to Table B
  const handleRecordRun = useCallback(() => {
    const sample = sampleRef.current;
    const params = paramsRef.current;
    const useExact = sample.phase === 'stopped';
    const n2Val = useExact ? params.n2Rev : sample.freeRotations;
    const t2Val =
      autoTriggerStopwatch && useExact
        ? params.t2Sec
        : stopwatchDisplaySec > 0
          ? stopwatchDisplaySec
          : sample.coastElapsedSec;

    if (n2Val <= 0 || t2Val <= 0) return;

    const entry: TableBEntry = {
      massG: selectedMass,
      n1: selectedN1,
      n2: round3(n2Val),
      t2: round3(t2Val),
    };

    setTableBEntries((prev) => {
      const filtered = prev.filter(
        (e) => !(e.n1 === entry.n1 && e.massG === entry.massG),
      );
      return [...filtered, entry];
    });
    setTableBFilter(selectedN1);
    setRecordFeedback(`Recorded ${selectedMass} g (n₁=${selectedN1})`);
    window.setTimeout(() => setRecordFeedback(null), 2200);
  }, [selectedMass, selectedN1, autoTriggerStopwatch, stopwatchDisplaySec]);

  const handleUpdateTableARow = useCallback((index: number, msrCm: number, vsc: number) => {
    setRawTableA((prev) => {
      const next = [...prev];
      next[index] = {
        msrCm: Math.max(0, Math.min(5, round3(msrCm))),
        vsc: Math.max(0, Math.min(9, Math.round(vsc))),
      };
      return next;
    });
  }, []);

  const handleLoadDemo = useCallback(() => {
    setTableBFilter('all');
    fetchDemoDataset(tableA.radiusCm)
      .then((entries) => {
        setTableBEntries(entries);
      })
      .catch(() => {
        setTableBEntries(generateDemoDataset(tableA.radiusCm));
      });
  }, [tableA.radiusCm]);

  const handleClearTableB = useCallback(() => {
    setTableBEntries([]);
  }, []);

  const handleDeleteEntry = useCallback((n1: AllowedN1, massG: number) => {
    setTableBEntries((prev) => prev.filter((e) => !(e.n1 === n1 && e.massG === massG)));
  }, []);

  const canRecordRun = phase === 'stopped' || (phase === 'coasting' && hudFreeExact > 0.25);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#e6dcc8] text-slate-900">
      {/* ======================================================= */}
      {/* FULL-VIEWPORT 3D SCENE (Always mounted, never resets)   */}
      {/* ======================================================= */}
      <div className="absolute inset-0">
        <FlywheelCanvas
          sampleRef={sampleRef}
          selectedN1={selectedN1}
          selectedMass={selectedMass}
          cameraPreset={cameraPreset}
          cameraRequestNonce={cameraRequestNonce}
          caliperActive={caliperOpen}
          caliperJawCm={caliperJawCm}
          pointerFlashRef={pointerFlashRef}
          isActiveLoop={phase === 'falling' || phase === 'coasting'}
        />
      </div>

      {/* ======================================================= */}
      {/* SLIM 3-ZONE TOP HEADER BAR (52px, solid, zero blur)     */}
      {/* ======================================================= */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-[52px] items-center justify-between gap-8 border-b border-[#d6cbb7] bg-[#fbf7f0] px-4 sm:px-6">
        {/* Zone 1: Single-line Wordmark */}
        <span className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-[#2b1d12]">
          Flywheel Lab
        </span>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex items-center gap-5 sm:gap-7" aria-label="Lab sections">
          {(
            [
              { id: 'apparatus', label: 'Apparatus' },
              { id: 'data', label: `Data & Graphs${tableBEntries.length > 0 ? ` (${tableBEntries.length})` : ''}` },
              { id: 'whiteboard', label: 'Chalkboard' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative h-[52px] shrink-0 whitespace-nowrap text-xs font-medium transition-colors sm:text-sm ${
                  active
                    ? 'text-[#1b3b2d]'
                    : 'text-[#6e6050] hover:text-[#2b1d12]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1b3b2d]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={caliperOpen ? handleCloseCaliper : handleOpenCaliper}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1b3b2d] px-3.5 py-2 text-xs font-medium text-[#fef9c3] transition-colors hover:bg-[#234d3a]"
          >
            <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{caliperOpen ? 'Close Caliper' : 'Vernier Caliper'}</span>
          </button>
        </div>
      </header>

      {/* ======================================================= */}
      {/* SECONDARY OVERLAY VIEWS (Data & Graphs / Whiteboard)    */}
      {/* ======================================================= */}
      {activeTab === 'data' && (
        <main className="fixed inset-x-0 bottom-0 top-[52px] z-20">
          <DataAndGraphsPanel
            tableA={tableA}
            onUpdateTableARow={handleUpdateTableARow}
            entries={tableBEntries}
            activeN1Filter={tableBFilter}
            onChangeN1Filter={setTableBFilter}
            onOpenCaliper={handleOpenCaliper}
            onLoadDemo={handleLoadDemo}
            onClearTableB={handleClearTableB}
            onDeleteEntry={handleDeleteEntry}
          />
        </main>
      )}

      {activeTab === 'whiteboard' && (
        <main className="fixed inset-x-0 bottom-0 top-[52px] z-20">
          <WhiteboardPanel
            meanRadiusCm={tableA.radiusCm}
            meanInertiaCgs={meanInertiaAll}
          />
        </main>
      )}

      {/* ======================================================= */}
      {/* TRANSIENT PHASE / DETACHMENT CUE (No pulsing dots!)     */}
      {/* ======================================================= */}
      {activeTab === 'apparatus' && cueBanner && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-[68px] z-20 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-900 shadow-md whitespace-nowrap"
        >
          {cueBanner}
        </div>
      )}

      {/* Compact Phase & Radius line (top-left of 3D view, quiet unboxed metadata) */}
      {activeTab === 'apparatus' && !caliperOpen && (
        <div className="pointer-events-none fixed left-5 top-[66px] z-10 hidden items-center gap-2 text-xs text-slate-600 sm:flex">
          <span className="font-medium text-slate-900">
            {phase === 'idle' && 'Ready to release'}
            {phase === 'falling' && 'Stage 1 · Accelerating'}
            {phase === 'coasting' && 'Stage 2 · Free deceleration'}
            {phase === 'stopped' && 'Complete'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">r = {tableA.radiusCm.toFixed(3)} cm</span>
          <span aria-hidden="true">·</span>
          <span>Drag to orbit · Scroll to zoom</span>
        </div>
      )}

      {/* ======================================================= */}
      {/* VERNIER CALIPER INSPECTION MODAL                        */}
      {/* ======================================================= */}
      <VernierCaliperModal
        open={caliperOpen}
        onClose={handleCloseCaliper}
        jawOpeningCm={caliperJawCm}
        onJawOpeningChange={setCaliperJawCm}
        readings={tableA.readings}
        onLogTrial={(idx, msr, vsc) => handleUpdateTableARow(idx, msr, vsc)}
      />

      {/* ======================================================= */}
      {/* UNIFIED COLLAPSIBLE BOTTOM CONTROL & INSTRUMENT DOCK    */}
      {/* Only visible on the 3D Apparatus tab so Data/Board are clear */}
      {/* ======================================================= */}
      {activeTab === 'apparatus' && (
      <div
        className={`fixed bottom-3 left-1/2 z-30 w-[min(1340px,97vw)] -translate-x-1/2 transition-transform duration-200 ease-out ${
          dockCollapsed ? 'translate-y-[calc(100%+16px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand tab attached to top edge of dock */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            className="inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-[#d6cbb7] bg-[#fbf7f0] px-3 py-0.5 text-[11px] font-medium text-[#5a4a3a] shadow-sm transition-colors hover:text-[#2b1d12]"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                Hide Controls
              </>
            )}
          </button>
        </div>

        {/* Main solid dock card (NO backdrop-filter over WebGL!) */}
        <div className="rounded-xl border border-[#d6cbb7] bg-[#fbf7f0] px-3 py-2 shadow-lg sm:px-3.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 xl:flex-nowrap">
            {/* 1. Apparatus Controls: n1, m, speed, release/reset */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* n1 wound turns */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="select-n1" className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Turns n₁
                </label>
                <select
                  id="select-n1"
                  value={selectedN1}
                  disabled={phase === 'falling' || phase === 'coasting'}
                  onChange={(e) => setSelectedN1(Number(e.target.value) as AllowedN1)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-medium text-slate-900 disabled:opacity-50"
                >
                  {ALLOWED_N1.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              {/* m slotted mass */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="select-mass" className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Mass m
                </label>
                <select
                  id="select-mass"
                  value={selectedMass}
                  disabled={phase === 'falling' || phase === 'coasting'}
                  onChange={(e) => setSelectedMass(Number(e.target.value) as AllowedMass)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-medium text-slate-900 disabled:opacity-50"
                >
                  {ALLOWED_MASSES.map((m) => (
                    <option key={m} value={m}>
                      {m} g
                    </option>
                  ))}
                </select>
              </div>

              {/* Speed toggle */}
              <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                {([1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSimSpeed(sp)}
                    aria-label={`Simulation speed ${sp}x`}
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                      simSpeed === sp
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              {/* Release / Reset actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleReleaseMass}
                  disabled={phase === 'falling' || phase === 'coasting'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Release Mass
                </button>
                <button
                  type="button"
                  onClick={handleResetApparatus}
                  aria-label="Reset flywheel apparatus"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setAudioEnabled((v) => !v)}
                  aria-label={audioEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  {audioEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="hidden h-8 w-px bg-slate-200 lg:block" aria-hidden="true" />

            {/* 2. Automated Revolution Counter */}
            <div className="flex items-center gap-3">
              <div>
                <div className="text-[10px] font-medium text-slate-500">Unwind n₁</div>
                <div
                  data-testid="counter-n1"
                  className="font-mono text-sm font-semibold tabular-nums text-slate-900"
                >
                  {hudUnwound.toFixed(2)}<span className="text-xs font-normal text-slate-400">/{selectedN1}</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium text-slate-500">Free Rotations n₂</div>
                <div
                  data-testid="counter-n2"
                  className="font-mono text-sm font-semibold tabular-nums text-sky-700"
                >
                  {phase === 'stopped' ? round3(hudFreeExact).toFixed(3) : hudCrossings}
                </div>
              </div>
            </div>

            <div className="hidden h-8 w-px bg-slate-200 lg:block" aria-hidden="true" />

            {/* 3. Digital Lab Stopwatch (MM:SS.mmm) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1">
                <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400">
                  <span>Stopwatch</span>
                  <span className="font-mono">{autoTriggerStopwatch ? 'AUTO' : 'MAN'}</span>
                </div>
                <div
                  data-testid="stopwatch-display"
                  className="font-mono text-sm font-semibold tracking-wider tabular-nums text-emerald-400"
                >
                  {formatStopwatch(stopwatchDisplaySec)}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={stopwatchRunning ? handleSwStop : handleSwStart}
                  aria-label={stopwatchRunning ? 'Stop stopwatch' : 'Start stopwatch'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-700 transition-colors hover:bg-slate-100"
                >
                  {stopwatchRunning ? (
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSwReset}
                  aria-label="Reset stopwatch"
                  className="inline-flex h-8 items-center justify-center rounded-md border border-slate-200 px-2 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100"
                >
                  0
                </button>
                <label className="ml-1 flex items-center gap-1 text-[11px] text-slate-600 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoTriggerStopwatch}
                    onChange={(e) => setAutoTriggerStopwatch(e.target.checked)}
                    className="h-3.5 w-3.5 accent-sky-700"
                  />
                  Auto
                </label>
              </div>
            </div>

            <div className="hidden h-8 w-px bg-slate-200 xl:block" aria-hidden="true" />

            {/* 4. Camera Presets & Record Run Button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'overview', label: 'Lab' },
                    { id: 'axle', label: 'Axle' },
                    { id: 'pointer', label: 'Pointer' },
                    { id: 'whiteboard', label: 'Board' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => requestCamera(cam.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      cameraPreset === cam.id && activeTab === 'apparatus' && !caliperOpen
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRecordRun}
                disabled={!canRecordRun}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {recordFeedback ?? 'Record Run'}
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Show Controls pill when collapsed */}
      {activeTab === 'apparatus' && dockCollapsed && (
        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          className="fixed bottom-4 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 shadow-md transition-colors hover:bg-slate-50 whitespace-nowrap"
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          Show Controls
        </button>
      )}
    </div>
  );
}
