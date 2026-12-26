import { useMemo, useState } from 'react';
import { Check, Ruler, X } from 'lucide-react';
import {
  TRUE_AXLE_DIAMETER_CM,
  VERNIER_LC_CM,
  format3,
  round3,
  type VernierReading,
} from '../physics/flywheelPhysics';

interface VernierCaliperModalProps {
  open: boolean;
  onClose: () => void;
  jawOpeningCm: number;
  onJawOpeningChange: (cm: number) => void;
  readings: VernierReading[];
  onLogTrial: (trialIndex: number, msrCm: number, vsc: number) => void;
}

export function VernierCaliperModal({
  open,
  onClose,
  jawOpeningCm,
  onJawOpeningChange,
  readings,
  onLogTrial,
}: VernierCaliperModalProps) {
  const [selectedTrial, setSelectedTrial] = useState<number>(0);
  const [justLogged, setJustLogged] = useState<number | null>(null);

  // Decompose current jaw opening into exact MSR (in 0.1 cm steps) and VSC (0..9)
  const scaleReadout = useMemo(() => {
    const clamped = Math.max(0, Math.min(4.0, jawOpeningCm));
    const totalHundredths = Math.round(clamped * 100);
    const msrTenths = Math.floor(totalHundredths / 10);
    const msrCm = round3(msrTenths / 10);
    const vsc = totalHundredths % 10;
    const totalCm = round3(msrCm + vsc * VERNIER_LC_CM);
    return { msrCm, vsc, totalCm };
  }, [jawOpeningCm]);

  if (!open) return null;

  // SVG magnified scale layout: 1 cm = 140 px (1 mm = 14 px)
  const pxPerCm = 140;
  const originX = 36;
  const mainY = 66;
  const maxCm = 4.2;
  const vernierZeroX = originX + scaleReadout.totalCm * pxPerCm;
  const svgWidth = Math.ceil(originX + maxCm * pxPerCm + 28);

  const handleClampTrial = (trialIdx: number) => {
    // Realistic slight repeat variation across 3 positions around true axle diameter (2.54 cm)
    const offsets = [0, -0.01, 0.01];
    const target = round3(TRUE_AXLE_DIAMETER_CM + (offsets[trialIdx] ?? 0));
    onJawOpeningChange(target);
  };

  const handleLog = () => {
    onLogTrial(selectedTrial, scaleReadout.msrCm, scaleReadout.vsc);
    setJustLogged(selectedTrial);
    window.setTimeout(() => setJustLogged(null), 1600);
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center sm:justify-end sm:p-6"
      role="dialog"
      aria-modal="false"
      aria-labelledby="caliper-modal-title"
    >
      <div className="pointer-events-auto w-full max-w-[540px] rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Ruler className="h-4 w-4 text-sky-700" aria-hidden="true" />
            <div>
              <h2 id="caliper-modal-title" className="text-sm font-semibold text-slate-900">
                Vernier Caliper Inspection
              </h2>
              <p className="text-xs text-slate-500">
                Least count L.C. = 0.01 cm · Zero error = 0.00 cm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vernier caliper tool"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Magnified Optical Scale SVG */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-[#f8fafc] p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
              <span>Magnified Main &amp; Vernier Scale</span>
              <span className="font-mono tabular-nums text-slate-900">
                Coincidence: #{scaleReadout.vsc}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgWidth} 142`}
              className="w-full min-w-[460px] select-none"
              role="img"
              aria-label={`Vernier caliper reading ${format3(scaleReadout.totalCm)} cm`}
            >
              {/* Main Scale Steel Beam */}
              <rect
                x="8"
                y="22"
                width={svgWidth - 16}
                height="44"
                rx="3"
                fill="#e2e8f0"
                stroke="#94a3b8"
                strokeWidth="1"
              />
              {/* Main Scale ticks (0 to 4.2 cm) */}
              {Array.from({ length: 43 }).map((_, mm) => {
                const x = originX + (mm / 10) * pxPerCm;
                const isCm = mm % 10 === 0;
                const isHalf = mm % 5 === 0 && !isCm;
                const tickH = isCm ? 22 : isHalf ? 15 : 10;
                return (
                  <g key={`m-${mm}`}>
                    <line
                      x1={x}
                      y1={mainY}
                      x2={x}
                      y2={mainY - tickH}
                      stroke="#0f172a"
                      strokeWidth={isCm ? 1.6 : 1}
                    />
                    {isCm && (
                      <text
                        x={x}
                        y="39"
                        textAnchor="middle"
                        fontSize="12"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                        fill="#0f172a"
                      >
                        {mm / 10}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Axle Contact Reference Band */}
              <line
                x1={originX}
                y1={16}
                x2={originX + TRUE_AXLE_DIAMETER_CM * pxPerCm}
                y2={16}
                stroke="#b45309"
                strokeWidth="2.5"
              />
              <text
                x={originX + (TRUE_AXLE_DIAMETER_CM * pxPerCm) / 2}
                y={12}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="#92400e"
                fontWeight="600"
              >
                Axle contact ≈ {TRUE_AXLE_DIAMETER_CM.toFixed(2)} cm
              </text>

              {/* Sliding Vernier Scale Plate (10 Vernier divisions = 9 Main Scale mm) */}
              <rect
                x={vernierZeroX - 10}
                y={mainY + 1}
                width={9 * (pxPerCm / 10) + 32}
                height="46"
                rx="3"
                fill="#cbd5e1"
                stroke="#475569"
                strokeWidth="1.2"
              />

              {/* Vernier Ticks (0 to 10) */}
              {Array.from({ length: 11 }).map((_, v) => {
                const vx = vernierZeroX + v * 0.9 * (pxPerCm / 10);
                const isCoincident = v === scaleReadout.vsc;
                return (
                  <g key={`v-${v}`}>
                    {isCoincident && (
                      <line
                        x1={vx}
                        y1={mainY - 24}
                        x2={vx}
                        y2={mainY + 46}
                        stroke="#0284c7"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                      />
                    )}
                    <line
                      x1={vx}
                      y1={mainY + 1}
                      x2={vx}
                      y2={mainY + (v === 0 || v === 5 || v === 10 ? 22 : 15)}
                      stroke={isCoincident ? '#0284c7' : '#0f172a'}
                      strokeWidth={isCoincident ? 2.2 : 1.1}
                    />
                    {(v === 0 || v === 5 || v === 10 || isCoincident) && (
                      <text
                        x={vx}
                        y={isCoincident && v !== 0 && v !== 5 && v !== 10 ? mainY + 42 : mainY + 34}
                        textAnchor="middle"
                        fontSize={isCoincident ? '11' : '10'}
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight={isCoincident ? '700' : '500'}
                        fill={isCoincident ? '#0369a1' : '#1e293b'}
                      >
                        {v}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Label footer */}
              <text
                x="10"
                y="132"
                fontSize="10.5"
                fontFamily="IBM Plex Mono, monospace"
                fill="#475569"
              >
                0–4 cm Main Scale (above) · 10-div Vernier Scale (below)
              </text>
            </svg>
          </div>

          {/* Jaw Opening Slider + Snap Button */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="caliper-jaw-slider" className="font-medium text-slate-700">
                Jaw Opening
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {format3(scaleReadout.totalCm)} cm
              </span>
            </div>
            <input
              id="caliper-jaw-slider"
              type="range"
              min="0"
              max="3.80"
              step="0.01"
              value={jawOpeningCm}
              onChange={(e) => onJawOpeningChange(parseFloat(e.target.value))}
              className="lab-slider w-full"
            />
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleClampTrial(selectedTrial)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                Clamp to Axle (Trial {selectedTrial + 1})
              </button>
              <span className="text-[11px] text-slate-500">
                Or drag slider manually
              </span>
            </div>
          </div>

          {/* Live Reading Breakdown */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70">
            <div className="px-3 py-2.5 text-center">
              <div className="text-[11px] text-slate-500">MSR (cm)</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                {scaleReadout.msrCm.toFixed(1)}
              </div>
            </div>
            <div className="px-3 py-2.5 text-center">
              <div className="text-[11px] text-slate-500">VSC (div)</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-sky-700">
                {scaleReadout.vsc}
              </div>
            </div>
            <div className="px-3 py-2.5 text-center">
              <div className="text-[11px] text-slate-500">Total d (cm)</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                {format3(scaleReadout.totalCm)}
              </div>
            </div>
          </div>

          {/* Trial Selector & Existing Readings */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Select Trial Slot (Table A)</span>
              <span className="font-mono text-[11px] text-slate-500">
                d = MSR + VSC × 0.01
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((idx) => {
                const r = readings[idx];
                const active = selectedTrial === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedTrial(idx)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[11px] font-medium">Trial {idx + 1}</div>
                    <div className="font-mono text-xs tabular-nums">
                      {r ? `${format3(r.totalDCm)} cm` : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Done
            </button>
            <button
              type="button"
              onClick={handleLog}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              {justLogged === selectedTrial ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Logged to Trial {selectedTrial + 1}
                </>
              ) : (
                <>Log Reading to Table A</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
