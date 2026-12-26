import { useMemo, useState } from 'react';
import { Download, Ruler, Sparkles, Trash2 } from 'lucide-react';
import {
  ALLOWED_N1,
  buildTableBRowsForN1,
  computeLinearRegression,
  computeMeanInertia,
  exportTablesToCsv,
  format3,
  type AllowedN1,
  type Point2D,
  type TableASummary,
  type TableBComputedRow,
  type TableBEntry,
} from '../physics/flywheelPhysics';

const SERIES_COLORS: Record<AllowedN1, string> = {
  4: '#0284c7', // sky-600
  6: '#0f172a', // slate-900
  8: '#b45309', // amber-700
};

interface InteractiveScatterProps {
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  seriesData: Array<{
    n1: AllowedN1;
    points: Array<Point2D & { massG: number; inertia: number | null }>;
    color: string;
  }>;
  emptyHint: string;
}

function InteractiveScatterGraph({
  title,
  subtitle,
  xLabel,
  yLabel,
  seriesData,
  emptyHint,
}: InteractiveScatterProps) {
  const [hovered, setHovered] = useState<{
    x: number;
    y: number;
    n1: AllowedN1;
    massG: number;
    inertia: number | null;
    px: number;
    py: number;
  } | null>(null);

  const w = 520;
  const h = 290;
  const pad = { top: 22, right: 24, bottom: 48, left: 62 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allPoints = seriesData.flatMap((s) => s.points);
  const hasPoints = allPoints.length > 0;

  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    if (!hasPoints) return { xMin: 0, xMax: 100, yMin: 0, yMax: 10 };
    const xs = allPoints.map((p) => p.x);
    const ys = allPoints.map((p) => p.y);
    const minX = Math.min(0, ...xs);
    const maxX = Math.max(...xs) * 1.12;
    const minY = Math.min(0, ...ys);
    const maxY = Math.max(...ys) * 1.15;
    return {
      xMin: minX,
      xMax: maxX <= minX ? minX + 1 : maxX,
      yMin: minY,
      yMax: maxY <= minY ? minY + 1 : maxY,
    };
  }, [allPoints, hasPoints]);

  const toPxX = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const toPxY = (y: number) => pad.top + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  const ticks = 4;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
          {seriesData.map((s) => {
            const reg = computeLinearRegression(s.points);
            return (
              <span key={s.n1} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                n₁={s.n1}
                {reg ? ` (slope ${format3(reg.slope)})` : ''}
              </span>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={title}>
          {/* Grid lines */}
          {Array.from({ length: ticks + 1 }).map((_, i) => {
            const gx = xMin + (i / ticks) * (xMax - xMin);
            const gy = yMin + (i / ticks) * (yMax - yMin);
            const px = toPxX(gx);
            const py = toPxY(gy);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={py}
                  x2={pad.left + plotW}
                  y2={py}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
                <line
                  x1={px}
                  y1={pad.top}
                  x2={px}
                  y2={pad.top + plotH}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={py + 4}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#64748b"
                >
                  {format3(gy).replace(/\.000$/, '')}
                </text>
                <text
                  x={px}
                  y={pad.top + plotH + 16}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#64748b"
                >
                  {format3(gx).replace(/\.000$/, '')}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={pad.left}
            y1={pad.top}
            x2={pad.left}
            y2={pad.top + plotH}
            stroke="#334155"
            strokeWidth="1.4"
          />
          <line
            x1={pad.left}
            y1={pad.top + plotH}
            x2={pad.left + plotW}
            y2={pad.top + plotH}
            stroke="#334155"
            strokeWidth="1.4"
          />

          {/* Axis Labels */}
          <text
            x={pad.left + plotW / 2}
            y={h - 10}
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="500"
            fill="#1e293b"
          >
            {xLabel}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="500"
            fill="#1e293b"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          >
            {yLabel}
          </text>

          {/* Regression lines & Data Points */}
          {seriesData.map((s) => {
            const reg = computeLinearRegression(s.points);
            return (
              <g key={s.n1}>
                {reg && (
                  <line
                    x1={toPxX(xMin)}
                    y1={toPxY(reg.slope * xMin + reg.intercept)}
                    x2={toPxX(xMax)}
                    y2={toPxY(reg.slope * xMax + reg.intercept)}
                    stroke={s.color}
                    strokeWidth="2"
                    strokeDasharray="5 3"
                    opacity="0.72"
                  />
                )}
                {s.points.map((pt, idx) => {
                  const cx = toPxX(pt.x);
                  const cy = toPxY(pt.y);
                  return (
                    <circle
                      key={`${s.n1}-${idx}`}
                      cx={cx}
                      cy={cy}
                      r={5}
                      fill="#ffffff"
                      stroke={s.color}
                      strokeWidth="2.4"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() =>
                        setHovered({
                          x: pt.x,
                          y: pt.y,
                          n1: s.n1,
                          massG: pt.massG,
                          inertia: pt.inertia,
                          px: cx,
                          py: cy,
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                    />
                  );
                })}
              </g>
            );
          })}

          {!hasPoints && (
            <text
              x={pad.left + plotW / 2}
              y={pad.top + plotH / 2}
              textAnchor="middle"
              fontSize="12"
              fill="#64748b"
            >
              {emptyHint}
            </text>
          )}
        </svg>

        {hovered && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-white shadow-md"
            style={{
              left: `${Math.min(72, Math.max(8, (hovered.px / w) * 100))}%`,
              top: `${Math.max(4, (hovered.py / h) * 100 - 22)}%`,
            }}
          >
            <div>
              n₁={hovered.n1} · m={hovered.massG} g
            </div>
            <div>
              ({format3(hovered.x)}, {format3(hovered.y)})
            </div>
          </div>
        )}
      </div>

      {/* Linear fit summary line */}
      {hasPoints && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
          {seriesData.map((s) => {
            const reg = computeLinearRegression(s.points);
            if (!reg) return (
              <span key={s.n1}>n₁={s.n1}: log ≥2 runs for fit</span>
            );
            return (
              <span key={s.n1} className="font-mono tabular-nums">
                n₁={s.n1}: y = {format3(reg.slope)}x {reg.intercept >= 0 ? '+' : '−'}{' '}
                {format3(Math.abs(reg.intercept))} · R² = {format3(reg.rSquared)}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface DataAndGraphsPanelProps {
  tableA: TableASummary;
  onUpdateTableARow: (index: number, msrCm: number, vsc: number) => void;
  entries: TableBEntry[];
  activeN1Filter: AllowedN1 | 'all';
  onChangeN1Filter: (filter: AllowedN1 | 'all') => void;
  onOpenCaliper: () => void;
  onLoadDemo: () => void;
  onClearTableB: () => void;
  onDeleteEntry: (n1: AllowedN1, massG: number) => void;
}

export function DataAndGraphsPanel({
  tableA,
  onUpdateTableARow,
  entries,
  activeN1Filter,
  onChangeN1Filter,
  onOpenCaliper,
  onLoadDemo,
  onClearTableB,
  onDeleteEntry,
}: DataAndGraphsPanelProps) {
  const visibleN1List: AllowedN1[] =
    activeN1Filter === 'all' ? [...ALLOWED_N1] : [activeN1Filter];

  const rowsByN1 = useMemo(() => {
    const map: Record<AllowedN1, TableBComputedRow[]> = {
      4: buildTableBRowsForN1(4, entries, tableA.radiusCm),
      6: buildTableBRowsForN1(6, entries, tableA.radiusCm),
      8: buildTableBRowsForN1(8, entries, tableA.radiusCm),
    };
    return map;
  }, [entries, tableA.radiusCm]);

  const activeRows: TableBComputedRow[] = useMemo(() => {
    if (activeN1Filter === 'all') {
      const merged: TableBComputedRow[] = [];
      let serial = 1;
      for (const n1 of ALLOWED_N1) {
        for (const r of rowsByN1[n1]) {
          if (r.n2 !== null) {
            merged.push({ ...r, sNo: serial++ });
          }
        }
      }
      return merged;
    }
    return rowsByN1[activeN1Filter];
  }, [activeN1Filter, rowsByN1]);

  const meanI = useMemo(() => computeMeanInertia(activeRows), [activeRows]);

  const graph1Series = useMemo(
    () =>
      visibleN1List
        .map((n1) => ({
          n1,
          color: SERIES_COLORS[n1],
          points: rowsByN1[n1]
            .filter((r) => r.ratioOnePlusN2N1 !== null)
            .map((r) => ({
              x: r.massG,
              y: r.ratioOnePlusN2N1 as number,
              massG: r.massG,
              inertia: r.momentOfInertia,
            })),
        }))
        .filter((s) => activeN1Filter !== 'all' || s.points.length > 0),
    [visibleN1List, rowsByN1, activeN1Filter],
  );

  const graph2Series = useMemo(
    () =>
      visibleN1List
        .map((n1) => ({
          n1,
          color: SERIES_COLORS[n1],
          points: rowsByN1[n1]
            .filter((r) => r.n2 !== null && r.t2Sq !== null)
            .map((r) => ({
              x: r.t2Sq as number,
              y: r.n2 as number,
              massG: r.massG,
              inertia: r.momentOfInertia,
            })),
        }))
        .filter((s) => activeN1Filter !== 'all' || s.points.length > 0),
    [visibleN1List, rowsByN1, activeN1Filter],
  );

  const handleExportCsv = () => {
    const csv = exportTablesToCsv(tableA, entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flywheel_moment_of_inertia_observations.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#efe8da] px-4 pb-10 pt-5 sm:px-8">
      <div className="mx-auto max-w-[1220px] space-y-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Observation Tables &amp; Analysis
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              All derived quantities are automatically computed and rounded to 3 decimal places.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
              Fill Complete Set
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div className="text-xs text-slate-500">Mean Axle Diameter (d)</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {format3(tableA.meanDiameterCm)} <span className="text-sm font-normal text-slate-500">cm</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div className="text-xs text-slate-500">Mean Axle Radius (r = d/2)</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {format3(tableA.radiusCm)} <span className="text-sm font-normal text-slate-500">cm</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div className="text-xs text-slate-500">
              Mean Moment of Inertia (I)
              {activeN1Filter !== 'all' ? ` · n₁ = ${activeN1Filter}` : ' · All Runs'}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-700">
              {meanI !== null ? format3(meanI) : '—'}{' '}
              <span className="text-sm font-normal text-slate-500">g·cm²</span>
            </div>
          </div>
        </div>

        {/* Table A: Radius of Axle */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Table A: For Radius of Axle (Vernier Calipers, L.C. = 0.01 cm)
              </h2>
              <p className="text-xs text-slate-500">
                Edit readings directly or measure using the 3D Vernier caliper tool.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCaliper}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <Ruler className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
              Open Vernier Caliper
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">S.No</th>
                  <th className="px-4 py-2.5 font-medium">Main Scale Reading (cm)</th>
                  <th className="px-4 py-2.5 font-medium">Vernier Scale Coincidence</th>
                  <th className="px-4 py-2.5 font-medium">Total Reading d (cm)</th>
                  <th className="px-4 py-2.5 font-medium">Mean Diameter d (cm)</th>
                  <th className="px-4 py-2.5 font-medium">Radius r = d/2 (cm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-900">
                {tableA.readings.map((r, idx) => (
                  <tr key={r.sNo}>
                    <td className="px-4 py-2.5 text-slate-500">{r.sNo}</td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        aria-label={`Trial ${r.sNo} main scale reading in cm`}
                        value={r.msrCm}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          onUpdateTableARow(idx, Number.isFinite(v) ? v : 0, r.vsc);
                        }}
                        className="w-24 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-sky-600"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="9"
                        aria-label={`Trial ${r.sNo} vernier scale coincidence`}
                        value={r.vsc}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          onUpdateTableARow(idx, r.msrCm, Number.isFinite(v) ? v : 0);
                        }}
                        className="w-20 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-sky-600"
                      />
                    </td>
                    <td className="px-4 py-2.5 font-medium">{format3(r.totalDCm)}</td>
                    {idx === 0 && (
                      <>
                        <td
                          rowSpan={3}
                          className="border-l border-slate-100 bg-slate-50/40 px-4 py-2.5 align-middle font-semibold text-slate-900"
                        >
                          {format3(tableA.meanDiameterCm)}
                        </td>
                        <td
                          rowSpan={3}
                          className="border-l border-slate-100 bg-slate-50/40 px-4 py-2.5 align-middle font-semibold text-sky-700"
                        >
                          {format3(tableA.radiusCm)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Table B: Main Flywheel Observations */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Table B: For n₁, n₂, t₂, and Moment of Inertia I
              </h2>
              <p className="text-xs text-slate-500">
                I = [ n₂ · m (2gh − r²ω²) ] / [ ω² (n₁ + n₂) ] · g = 980 cm/s²
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {([...ALLOWED_N1, 'all'] as const).map((opt) => (
                  <button
                    key={String(opt)}
                    type="button"
                    onClick={() => onChangeN1Filter(opt)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeN1Filter === opt
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt === 'all' ? 'All n₁' : `n₁ = ${opt}`}
                  </button>
                ))}
              </div>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={onClearTableB}
                  aria-label="Clear Table B entries"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-medium">S.No</th>
                  <th className="px-3 py-2.5 font-medium">Mass m (g)</th>
                  <th className="px-3 py-2.5 font-medium">Wound Turns n₁</th>
                  <th className="px-3 py-2.5 font-medium">Free Rotations n₂</th>
                  <th className="px-3 py-2.5 font-medium">Time t₂ (s)</th>
                  <th className="px-3 py-2.5 font-medium">t₂² (s²)</th>
                  <th className="px-3 py-2.5 font-medium">1 + n₂/n₁</th>
                  <th className="px-3 py-2.5 font-medium">ω = 4πn₂/t₂ (rad/s)</th>
                  <th className="px-3 py-2.5 font-medium">I (g·cm²)</th>
                  <th className="px-3 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-900">
                {activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center font-sans text-xs text-slate-500">
                      No runs logged yet. Run the simulation and click &ldquo;Record Run&rdquo;, or select &ldquo;Fill Complete Set&rdquo;.
                    </td>
                  </tr>
                ) : (
                  activeRows.map((row) => (
                    <tr key={`${row.n1}-${row.massG}`} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 text-slate-500">{row.sNo}</td>
                      <td className="px-3 py-2.5 font-medium">{row.massG}</td>
                      <td className="px-3 py-2.5">{row.n1}</td>
                      <td className="px-3 py-2.5">{format3(row.n2)}</td>
                      <td className="px-3 py-2.5">{format3(row.t2)}</td>
                      <td className="px-3 py-2.5">{format3(row.t2Sq)}</td>
                      <td className="px-3 py-2.5">{format3(row.ratioOnePlusN2N1)}</td>
                      <td className="px-3 py-2.5">{format3(row.omega)}</td>
                      <td className="px-3 py-2.5 font-semibold text-sky-800">
                        {format3(row.momentOfInertia)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {row.n2 !== null ? (
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(row.n1, row.massG)}
                            aria-label={`Delete entry m=${row.massG}g, n1=${row.n1}`}
                            className="font-sans text-[11px] text-slate-400 transition-colors hover:text-red-600"
                          >
                            Remove
                          </button>
                        ) : (
                          <span className="font-sans text-[11px] text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Interactive Graphs */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <InteractiveScatterGraph
            title="Graph 1: m vs. (1 + n₂/n₁)"
            subtitle="Linear relation per fixed wound turns n₁; slope ≈ g·r / τ_f"
            xLabel="Slotted Mass m (g)"
            yLabel="1 + (n₂ / n₁)"
            seriesData={graph1Series}
            emptyHint="Record runs to plot m vs. (1 + n₂/n₁)"
          />
          <InteractiveScatterGraph
            title="Graph 2: n₂ vs. t₂²"
            subtitle="Confirms constant bearing friction torque; slope = τ_f / (4πI)"
            xLabel="Squared Time t₂² (s²)"
            yLabel="Free Rotations n₂"
            seriesData={graph2Series}
            emptyHint="Record runs to plot n₂ vs. t₂²"
          />
        </div>
      </div>
    </div>
  );
}
