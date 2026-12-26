import { GRAVITY_CGS, TRUE_AXLE_DIAMETER_CM, format3 } from '../physics/flywheelPhysics';

interface WhiteboardPanelProps {
  meanRadiusCm: number;
  meanInertiaCgs: number | null;
}

export function WhiteboardPanel({ meanRadiusCm, meanInertiaCgs }: WhiteboardPanelProps) {
  return (
    <div className="lab-scroll h-full w-full overflow-y-auto bg-[#e8dfd0] px-4 pb-10 pt-5 sm:px-8">
      {/* Classic walnut-framed forest-green slate school chalkboard */}
      <div className="mx-auto max-w-[960px] rounded-lg border-[10px] border-[#6b4423] bg-[#1b3b2d] p-6 text-[#f8fafc] shadow-xl sm:p-10">
        <div className="border-b-2 border-yellow-300/80 pb-4">
          <p className="text-xs font-medium tracking-wide text-emerald-200/85">
            School Physics Laboratory · Chalkboard Notes
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#fef9c3]">
            Determination of Moment of Inertia of a Flywheel
          </h1>
        </div>

        <div className="mt-6 space-y-7 text-sm text-slate-100">
          {/* Aim */}
          <section>
            <h2 className="text-sm font-semibold text-rose-300">Aim</h2>
            <p className="mt-1.5 leading-relaxed text-slate-100/95">
              To determine the moment of inertia (<span className="font-mono text-yellow-200">I</span>) of a heavy
              wall-mounted cast-iron flywheel about its own horizontal axis of rotation using the
              falling-mass energy conservation method.
            </p>
          </section>

          {/* Formulae */}
          <section>
            <h2 className="text-sm font-semibold text-sky-300">Working Formulae (CGS Units)</h2>
            <div className="mt-3 rounded-lg border border-dashed border-slate-200/60 bg-[#142d22]/80 p-5">
              <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-base font-semibold text-[#fef08a] sm:text-lg">
                <span>I</span>
                <span>=</span>
                <span className="inline-flex flex-col items-center leading-tight">
                  <span className="border-b border-yellow-200/80 px-3 pb-1">
                    n₂ · m · (2gh − r²ω²)
                  </span>
                  <span className="px-3 pt-1">ω² · (n₁ + n₂)</span>
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200/20 pt-4 font-mono text-xs text-slate-200 sm:grid-cols-3">
                <div>
                  <span className="text-emerald-200/80">Height of fall: </span>
                  <strong className="text-white">h = 2π r n₁</strong>
                </div>
                <div>
                  <span className="text-emerald-200/80">Angular velocity: </span>
                  <strong className="text-white">ω = 4π n₂ / t₂</strong>
                </div>
                <div>
                  <span className="text-emerald-200/80">Axle radius: </span>
                  <strong className="text-white">r = d / 2</strong>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-emerald-100/75">
              Note: Derived by equating the potential energy of the falling mass{' '}
              <span className="font-mono text-yellow-100">mgh</span> to rotational kinetic energy,
              linear kinetic energy, and constant bearing friction work across{' '}
              <span className="font-mono text-yellow-100">n₁</span> accelerating turns and{' '}
              <span className="font-mono text-yellow-100">n₂</span> free decelerating rotations.
            </p>
          </section>

          {/* Graphical Slope Relations */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200/30 bg-[#163125]/70 p-4">
              <h3 className="text-sm font-semibold text-sky-300">
                1. m vs. (1 + n₂ / n₁)
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-100/85">
                Plotted separately for each fixed number of wound turns (
                <span className="font-mono text-yellow-200">n₁ = 4, 6, 8</span>). Yields a straight
                line passing close to the origin with slope approximately{' '}
                <span className="font-mono text-yellow-200">g·r / τ_f</span> (since{' '}
                <span className="font-mono text-yellow-200">I ≫ mr²</span>).
              </p>
            </div>
            <div className="rounded-lg border border-slate-200/30 bg-[#163125]/70 p-4">
              <h3 className="text-sm font-semibold text-amber-300">2. n₂ vs. t₂²</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-100/85">
                During free deceleration,{' '}
                <span className="font-mono text-yellow-200">n₂ = (τ_f / 4πI) · t₂²</span>. All
                trials collapse onto a single straight line through the origin, confirming constant
                axle bearing friction torque.
              </p>
            </div>
          </section>

          {/* Live Apparatus Readings */}
          <section className="grid grid-cols-2 gap-3 border-t border-slate-200/25 pt-5 font-mono text-xs tabular-nums sm:grid-cols-4">
            <div>
              <div className="font-sans text-[11px] text-emerald-200/80">Gravity (g)</div>
              <div className="mt-0.5 text-sm font-semibold text-white">{GRAVITY_CGS} cm/s²</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-emerald-200/80">Nominal Diameter</div>
              <div className="mt-0.5 text-sm font-semibold text-white">
                {TRUE_AXLE_DIAMETER_CM.toFixed(3)} cm
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-emerald-200/80">Measured Radius (r)</div>
              <div className="mt-0.5 text-sm font-semibold text-yellow-200">
                {format3(meanRadiusCm)} cm
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-emerald-200/80">Experimental Mean I</div>
              <div className="mt-0.5 text-sm font-semibold text-yellow-200">
                {meanInertiaCgs !== null ? `${format3(meanInertiaCgs)} g·cm²` : 'Pending runs'}
              </div>
            </div>
          </section>
        </div>

        {/* Bottom decorative chalk & eraser tray strip */}
        <div className="mt-8 flex items-center justify-end gap-3 border-t border-amber-900/50 pt-3">
          <span className="inline-block h-1.5 w-10 rounded-full bg-slate-100/90" aria-hidden="true" />
          <span className="inline-block h-1.5 w-8 rounded-full bg-yellow-300/90" aria-hidden="true" />
          <span className="inline-block h-1.5 w-7 rounded-full bg-rose-300/90" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
