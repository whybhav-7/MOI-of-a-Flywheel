/**
 * Pure physics simulation engine and observation-table calculations
 * for the "Determination of Moment of Inertia of a Flywheel" experiment.
 *
 * Units: CGS throughout (grams, centimeters, seconds, dynes).
 */

export const GRAVITY_CGS = 980; // cm/s^2
export const TRUE_AXLE_DIAMETER_CM = 2.54; // cm (1 inch steel axle)
export const TRUE_AXLE_RADIUS_CM = TRUE_AXLE_DIAMETER_CM / 2; // 1.27 cm
export const VERNIER_LC_CM = 0.01; // cm

// Apparatus physical properties (calibrated for realistic, watchable lab timings)
export const TRUE_INERTIA_CGS = 36000; // g·cm^2
export const FRICTION_TORQUE_CGS = 34000; // dyn·cm (constant bearing friction torque)

// Vertical clearance from axle center to rubber landing pad on floor (cm)
export const AXLE_HEIGHT_CM = 122;
export const MASS_HANGER_HEIGHT_CM = 16;
export const INITIAL_SLACK_OFFSET_CM = 18; // Distance from axle center to top of hanger when fully wound

export const ALLOWED_N1 = [4, 6, 8] as const;
export type AllowedN1 = (typeof ALLOWED_N1)[number];

export const ALLOWED_MASSES = [100, 150, 200, 250, 300] as const;
export type AllowedMass = (typeof ALLOWED_MASSES)[number];

export type SimPhase = 'idle' | 'falling' | 'coasting' | 'stopped';

export interface RunParameters {
  massG: number;
  n1: number;
  radiusCm: number;
  inertiaCgs: number;
  frictionTorqueCgs: number;
  /** Total height fallen by hanging mass during n1 revolutions (cm) */
  fallHeightCm: number;
  /** Angular displacement during Stage 1 (rad) */
  theta1Rad: number;
  /** Angular acceleration during Stage 1 (rad/s^2) */
  alpha1: number;
  /** Duration of Stage 1 falling acceleration (s) */
  t1Sec: number;
  /** Peak angular velocity at exact instant of string detachment (rad/s) */
  omega0: number;
  /** Angular deceleration magnitude during Stage 2 coasting (rad/s^2) */
  alpha2: number;
  /** Duration of Stage 2 free rotation until halt (s) */
  t2Sec: number;
  /** Angular displacement during Stage 2 (rad) */
  theta2Rad: number;
  /** Exact number of free rotations after detachment */
  n2Rev: number;
  /** Total time from release until flywheel stops (s) */
  totalTimeSec: number;
  /** Initial string length below axle tangent (cm) */
  stringLengthCm: number;
}

export interface SimulationSample {
  phase: SimPhase;
  simTimeSec: number;
  /** Total flywheel rotation angle from t = 0 (rad) */
  angleRad: number;
  /** Instantaneous angular velocity (rad/s) */
  angularVelocity: number;
  /** Turns unwound from the axle during Stage 1 (0..n1) */
  unwoundTurns: number;
  /** Remaining turns still wound on the axle (n1..0) */
  remainingTurns: number;
  /** Vertical fall distance of mass during Stage 1 (cm) */
  heightFallenCm: number;
  /** Whether the string loop has slipped off the axle pin */
  stringDetached: boolean;
  /** Vertical drop distance of detached string+mass after Stage 1 (cm, clamped to floor pad) */
  postDetachDropCm: number;
  /** Exact continuous free rotations since detachment */
  freeRotations: number;
  /** Integer count of chalk-mark crossings past reference pointer since detachment */
  chalkCrossings: number;
  /** Elapsed time since detachment (clamped to [0, t2Sec]) */
  coastElapsedSec: number;
}

export interface VernierReading {
  sNo: number;
  msrCm: number;
  vsc: number;
  totalDCm: number;
}

export interface TableASummary {
  readings: VernierReading[];
  meanDiameterCm: number;
  radiusCm: number;
}

export interface TableBEntry {
  massG: AllowedMass;
  n1: AllowedN1;
  n2: number;
  t2: number;
}

export interface TableBComputedRow {
  sNo: number;
  massG: AllowedMass;
  n1: AllowedN1;
  n2: number | null;
  t2: number | null;
  t2Sq: number | null;
  ratioOnePlusN2N1: number | null;
  omega: number | null;
  momentOfInertia: number | null;
}

export interface RegressionResult {
  slope: number;
  intercept: number;
  rSquared: number;
  count: number;
}

export interface Point2D {
  x: number;
  y: number;
  label?: string;
}

/** Round a number strictly to 3 decimal places. */
export function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/** Format a number with exactly 3 decimal places. */
export function format3(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return round3(value).toFixed(3);
}

/** Format elapsed seconds as MM:SS.mmm for the digital lab stopwatch. */
export function formatStopwatch(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/**
 * Compute exact two-stage analytical kinematics for a flywheel run.
 * Stage 1 (0 <= t <= t1): falling mass drives flywheel with constant torque (m*g*r - tau_f).
 * Stage 2 (t1 < t <= t1 + t2): string detaches; constant bearing friction tau_f decelerates wheel.
 */
export function computeRunParameters(
  massG: number,
  n1: number,
  radiusCm: number = TRUE_AXLE_RADIUS_CM,
  inertiaCgs: number = TRUE_INERTIA_CGS,
  frictionTorqueCgs: number = FRICTION_TORQUE_CGS,
): RunParameters {
  const fallHeightCm = 2 * Math.PI * radiusCm * n1;
  const theta1Rad = 2 * Math.PI * n1;

  const netTorque = massG * GRAVITY_CGS * radiusCm - frictionTorqueCgs;
  const effectiveInertia = inertiaCgs + massG * radiusCm * radiusCm;
  const alpha1 = Math.max(0.01, netTorque / effectiveInertia);

  const t1Sec = Math.sqrt((2 * theta1Rad) / alpha1);
  const omega0 = alpha1 * t1Sec;

  const alpha2 = Math.max(0.001, frictionTorqueCgs / inertiaCgs);
  const t2Sec = omega0 / alpha2;
  const theta2Rad = 0.5 * omega0 * t2Sec;
  const n2Rev = theta2Rad / (2 * Math.PI);

  // Ensure string length is shorter than axle height so mass detaches cleanly before hitting floor pad.
  const maxSafeDropCm = AXLE_HEIGHT_CM - MASS_HANGER_HEIGHT_CM - 14;
  const stringLengthCm = Math.min(fallHeightCm, maxSafeDropCm);

  return {
    massG,
    n1,
    radiusCm,
    inertiaCgs,
    frictionTorqueCgs,
    fallHeightCm,
    theta1Rad,
    alpha1,
    t1Sec,
    omega0,
    alpha2,
    t2Sec,
    theta2Rad,
    n2Rev,
    totalTimeSec: t1Sec + t2Sec,
    stringLengthCm,
  };
}

/**
 * Sample the exact physical state of the apparatus at simulation time `simTimeSec`.
 * The white chalk mark starts aligned with the reference pointer at theta = 0,
 * and during Stage 1 unwinds n1 full revolutions so detachment occurs exactly at theta = 2*pi*n1.
 */
export function sampleSimulationState(
  params: RunParameters,
  simTimeSec: number,
  isRunning: boolean,
): SimulationSample {
  if (!isRunning && simTimeSec <= 0) {
    return {
      phase: 'idle',
      simTimeSec: 0,
      angleRad: 0,
      angularVelocity: 0,
      unwoundTurns: 0,
      remainingTurns: params.n1,
      heightFallenCm: 0,
      stringDetached: false,
      postDetachDropCm: 0,
      freeRotations: 0,
      chalkCrossings: 0,
      coastElapsedSec: 0,
    };
  }

  const t = Math.max(0, simTimeSec);

  if (t < params.t1Sec) {
    const angleRad = 0.5 * params.alpha1 * t * t;
    const angularVelocity = params.alpha1 * t;
    const unwoundTurns = Math.min(params.n1, angleRad / (2 * Math.PI));
    const heightFallenCm = unwoundTurns * 2 * Math.PI * params.radiusCm;
    return {
      phase: 'falling',
      simTimeSec: t,
      angleRad,
      angularVelocity,
      unwoundTurns,
      remainingTurns: Math.max(0, params.n1 - unwoundTurns),
      heightFallenCm,
      stringDetached: false,
      postDetachDropCm: 0,
      freeRotations: 0,
      chalkCrossings: 0,
      coastElapsedSec: 0,
    };
  }

  // Stage 2: String detached, flywheel coasts under constant friction torque
  const dtCoast = Math.min(params.t2Sec, t - params.t1Sec);
  const freeAngle = params.omega0 * dtCoast - 0.5 * params.alpha2 * dtCoast * dtCoast;
  const clampedFreeAngle = Math.min(params.theta2Rad, Math.max(0, freeAngle));
  const freeRotations = clampedFreeAngle / (2 * Math.PI);
  const angularVelocity =
    t >= params.totalTimeSec ? 0 : Math.max(0, params.omega0 - params.alpha2 * dtCoast);

  // Detached mass drops under free fall from v0 = r * omega0 onto rubber pad
  const dtSinceDetach = Math.max(0, t - params.t1Sec);
  const v0Linear = params.radiusCm * params.omega0;
  const maxPostDrop = Math.max(
    6,
    AXLE_HEIGHT_CM - INITIAL_SLACK_OFFSET_CM - MASS_HANGER_HEIGHT_CM - params.fallHeightCm,
  );
  const rawPostDrop =
    v0Linear * dtSinceDetach + 0.5 * GRAVITY_CGS * dtSinceDetach * dtSinceDetach;
  const postDetachDropCm = Math.min(maxPostDrop, rawPostDrop);

  const isStopped = t >= params.totalTimeSec;

  return {
    phase: isStopped ? 'stopped' : 'coasting',
    simTimeSec: Math.min(t, params.totalTimeSec),
    angleRad: params.theta1Rad + clampedFreeAngle,
    angularVelocity,
    unwoundTurns: params.n1,
    remainingTurns: 0,
    heightFallenCm: params.fallHeightCm,
    stringDetached: true,
    postDetachDropCm,
    freeRotations,
    chalkCrossings: Math.floor(freeRotations + 1e-9),
    coastElapsedSec: dtCoast,
  };
}

/**
 * Compute Table A (Vernier Calipers, L.C. = 0.01 cm) derived values.
 */
export function computeTableACalculations(
  rawReadings: Array<{ msrCm: number | null; vsc: number | null }>,
  leastCountCm: number = VERNIER_LC_CM,
): TableASummary {
  const readings: VernierReading[] = rawReadings.map((r, idx) => {
    const msr = r.msrCm !== null && Number.isFinite(r.msrCm) ? r.msrCm : 0;
    const vsc = r.vsc !== null && Number.isFinite(r.vsc) ? Math.max(0, Math.min(9, Math.round(r.vsc))) : 0;
    const total = round3(msr + vsc * leastCountCm);
    return {
      sNo: idx + 1,
      msrCm: round3(msr),
      vsc,
      totalDCm: total,
    };
  });

  const valid = rawReadings
    .map((r, i) => ({ hasValue: r.msrCm !== null && r.msrCm > 0, val: readings[i].totalDCm }))
    .filter((item) => item.hasValue);

  const meanDiameterCm =
    valid.length > 0
      ? round3(valid.reduce((acc, item) => acc + item.val, 0) / valid.length)
      : TRUE_AXLE_DIAMETER_CM;

  return {
    readings,
    meanDiameterCm,
    radiusCm: round3(meanDiameterCm / 2),
  };
}

/**
 * Compute derived columns for a single row of Table B using the exact energy-balance relation:
 *   I = [ n2 * m * (2*g*h - r^2*omega^2) ] / [ omega^2 * (n1 + n2) ]
 * where h = 2*pi*r*n1 and omega = 4*pi*n2 / t2.
 */
export function computeMomentOfInertia(
  massG: number,
  n1: number,
  n2: number,
  t2Sec: number,
  radiusCm: number,
): {
  t2Sq: number;
  ratioOnePlusN2N1: number;
  omega: number;
  momentOfInertia: number;
} | null {
  if (
    !Number.isFinite(massG) ||
    !Number.isFinite(n1) ||
    !Number.isFinite(n2) ||
    !Number.isFinite(t2Sec) ||
    !Number.isFinite(radiusCm) ||
    n1 <= 0 ||
    n2 <= 0 ||
    t2Sec <= 0 ||
    radiusCm <= 0
  ) {
    return null;
  }

  const h = 2 * Math.PI * radiusCm * n1;
  const omega = (4 * Math.PI * n2) / t2Sec;
  const omegaSq = omega * omega;
  const t2Sq = t2Sec * t2Sec;
  const ratioOnePlusN2N1 = 1 + n2 / n1;

  const numerator = n2 * massG * (2 * GRAVITY_CGS * h - radiusCm * radiusCm * omegaSq);
  const denominator = omegaSq * (n1 + n2);
  const momentOfInertia = numerator / denominator;

  return {
    t2Sq: round3(t2Sq),
    ratioOnePlusN2N1: round3(ratioOnePlusN2N1),
    omega: round3(omega),
    momentOfInertia: round3(momentOfInertia),
  };
}

/** Build all 5 mass rows for Table B for a given n1. */
export function buildTableBRowsForN1(
  n1: AllowedN1,
  entries: TableBEntry[],
  radiusCm: number,
): TableBComputedRow[] {
  return ALLOWED_MASSES.map((massG, idx) => {
    const entry = entries.find((e) => e.n1 === n1 && e.massG === massG);
    if (!entry) {
      return {
        sNo: idx + 1,
        massG,
        n1,
        n2: null,
        t2: null,
        t2Sq: null,
        ratioOnePlusN2N1: null,
        omega: null,
        momentOfInertia: null,
      };
    }

    const derived = computeMomentOfInertia(massG, n1, entry.n2, entry.t2, radiusCm);
    return {
      sNo: idx + 1,
      massG,
      n1,
      n2: round3(entry.n2),
      t2: round3(entry.t2),
      t2Sq: derived ? derived.t2Sq : null,
      ratioOnePlusN2N1: derived ? derived.ratioOnePlusN2N1 : null,
      omega: derived ? derived.omega : null,
      momentOfInertia: derived ? derived.momentOfInertia : null,
    };
  });
}

/** Compute arithmetic mean of valid Moment of Inertia values, rounded to 3 decimal places. */
export function computeMeanInertia(rows: TableBComputedRow[]): number | null {
  const valid = rows
    .map((r) => r.momentOfInertia)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return round3(valid.reduce((acc, v) => acc + v, 0) / valid.length);
}

/** Ordinary least-squares linear regression returning slope, intercept, and R^2. */
export function computeLinearRegression(points: Point2D[]): RegressionResult | null {
  if (points.length < 2) return null;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumX2 += p.x * p.x;
  }
  const denom = n * sumX2 - sumX * sumX;
  if (Math.abs(denom) < 1e-12) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (const p of points) {
    const pred = slope * p.x + intercept;
    ssTot += (p.y - meanY) * (p.y - meanY);
    ssRes += (p.y - pred) * (p.y - pred);
  }
  const rSquared = ssTot < 1e-12 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  return {
    slope: round3(slope),
    intercept: round3(intercept),
    rSquared: round3(rSquared),
    count: n,
  };
}

/**
 * Generate a complete deterministic set of simulated observations across all n1 and masses.
 */
export function generateDemoDataset(radiusCm: number = TRUE_AXLE_RADIUS_CM): TableBEntry[] {
  const entries: TableBEntry[] = [];
  for (const n1 of ALLOWED_N1) {
    for (const massG of ALLOWED_MASSES) {
      const params = computeRunParameters(massG, n1, radiusCm);
      entries.push({
        massG,
        n1,
        n2: round3(params.n2Rev),
        t2: round3(params.t2Sec),
      });
    }
  }
  return entries;
}

/** Format both Table A and Table B into a clean CSV download string. */
export function exportTablesToCsv(
  tableA: TableASummary,
  entries: TableBEntry[],
): string {
  const lines: string[] = [];
  lines.push('Table A: Radius of Axle (Vernier Calipers, L.C. = 0.01 cm)');
  lines.push('S.No,Main Scale Reading (cm),Vernier Scale Coincidence,Total Reading d (cm),Mean Diameter d (cm),Radius r (cm)');
  tableA.readings.forEach((r, idx) => {
    lines.push(
      [
        r.sNo,
        format3(r.msrCm),
        r.vsc,
        format3(r.totalDCm),
        idx === 0 ? format3(tableA.meanDiameterCm) : '',
        idx === 0 ? format3(tableA.radiusCm) : '',
      ].join(','),
    );
  });

  lines.push('');
  lines.push('Table B: Determination of Moment of Inertia');
  lines.push('S.No,Mass m (g),Wound Turns n1,Free Rotations n2,Time t2 (s),t2^2 (s^2),1 + n2/n1,Angular Velocity omega (rad/s),Moment of Inertia I (g·cm^2)');

  const allComputed: TableBComputedRow[] = [];
  for (const n1 of ALLOWED_N1) {
    const rows = buildTableBRowsForN1(n1, entries, tableA.radiusCm);
    rows.forEach((row) => {
      if (row.n2 !== null) {
        allComputed.push(row);
        lines.push(
          [
            row.sNo,
            row.massG,
            row.n1,
            format3(row.n2),
            format3(row.t2),
            format3(row.t2Sq),
            format3(row.ratioOnePlusN2N1),
            format3(row.omega),
            format3(row.momentOfInertia),
          ].join(','),
        );
      }
    });
  }

  const meanI = computeMeanInertia(allComputed);
  if (meanI !== null) {
    lines.push('');
    lines.push(`Mean Moment of Inertia I (g·cm^2),${format3(meanI)}`);
  }

  return lines.join('\n');
}
