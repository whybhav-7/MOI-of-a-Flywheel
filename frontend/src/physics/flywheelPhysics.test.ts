import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_MASSES,
  ALLOWED_N1,
  AXLE_HEIGHT_CM,
  FRICTION_TORQUE_CGS,
  TRUE_AXLE_RADIUS_CM,
  TRUE_INERTIA_CGS,
  buildTableBRowsForN1,
  computeLinearRegression,
  computeMeanInertia,
  computeMomentOfInertia,
  computeRunParameters,
  computeTableACalculations,
  exportTablesToCsv,
  formatStopwatch,
  generateDemoDataset,
  round3,
  sampleSimulationState,
} from './flywheelPhysics';

test('energy balance recovers true moment of inertia across all n1 and masses', () => {
  for (const n1 of ALLOWED_N1) {
    for (const massG of ALLOWED_MASSES) {
      const p = computeRunParameters(massG, n1, TRUE_AXLE_RADIUS_CM);
      const calc = computeMomentOfInertia(massG, n1, p.n2Rev, p.t2Sec, TRUE_AXLE_RADIUS_CM);
      assert.ok(calc !== null, `expected valid calculation for m=${massG}, n1=${n1}`);
      assert.ok(
        Math.abs(calc.momentOfInertia - TRUE_INERTIA_CGS) < 5,
        `expected I≈${TRUE_INERTIA_CGS}, got ${calc.momentOfInertia} for m=${massG}, n1=${n1}`,
      );
      assert.ok(
        p.fallHeightCm < AXLE_HEIGHT_CM,
        `fall height ${p.fallHeightCm} must be less than axle height ${AXLE_HEIGHT_CM}`,
      );
    }
  }
});

test('two-stage simulation maintains continuity across detachment and counts chalk crossings', () => {
  const params = computeRunParameters(200, 6, TRUE_AXLE_RADIUS_CM);

  const idle = sampleSimulationState(params, 0, false);
  assert.equal(idle.phase, 'idle');
  assert.equal(idle.stringDetached, false);
  assert.equal(idle.chalkCrossings, 0);

  const beforeDetach = sampleSimulationState(params, params.t1Sec - 0.001, true);
  assert.equal(beforeDetach.phase, 'falling');
  assert.equal(beforeDetach.stringDetached, false);
  assert.ok(beforeDetach.unwoundTurns > 5.9 && beforeDetach.unwoundTurns < 6);

  const afterDetach = sampleSimulationState(params, params.t1Sec + 0.001, true);
  assert.equal(afterDetach.phase, 'coasting');
  assert.equal(afterDetach.stringDetached, true);
  assert.ok(Math.abs(afterDetach.angularVelocity - beforeDetach.angularVelocity) < 0.05);

  const midCoast = sampleSimulationState(params, params.t1Sec + params.t2Sec * 0.5, true);
  assert.equal(midCoast.phase, 'coasting');
  assert.ok(midCoast.chalkCrossings > 0 && midCoast.chalkCrossings < params.n2Rev);

  const stopped = sampleSimulationState(params, params.totalTimeSec + 1, true);
  assert.equal(stopped.phase, 'stopped');
  assert.equal(stopped.angularVelocity, 0);
  assert.ok(Math.abs(stopped.freeRotations - params.n2Rev) < 1e-6);
  assert.equal(stopped.chalkCrossings, Math.floor(params.n2Rev + 1e-9));
});

test('Table A Vernier caliper math rounds accurately to 3 decimal places', () => {
  const summary = computeTableACalculations([
    { msrCm: 2.5, vsc: 4 },
    { msrCm: 2.5, vsc: 3 },
    { msrCm: 2.5, vsc: 5 },
  ]);
  assert.equal(summary.readings[0].totalDCm, 2.54);
  assert.equal(summary.readings[1].totalDCm, 2.53);
  assert.equal(summary.readings[2].totalDCm, 2.55);
  assert.equal(summary.meanDiameterCm, 2.54);
  assert.equal(summary.radiusCm, 1.27);
});

test('linear regression slope of n2 vs t2^2 matches tau_f / (4 * pi * I)', () => {
  const demo = generateDemoDataset(TRUE_AXLE_RADIUS_CM);
  const rows = buildTableBRowsForN1(6, demo, TRUE_AXLE_RADIUS_CM);
  const pts = rows
    .filter((r) => r.n2 !== null && r.t2Sq !== null)
    .map((r) => ({ x: r.t2Sq as number, y: r.n2 as number }));
  const reg = computeLinearRegression(pts);
  assert.ok(reg !== null);
  const expectedSlope = FRICTION_TORQUE_CGS / (4 * Math.PI * TRUE_INERTIA_CGS);
  assert.ok(Math.abs(reg.slope - round3(expectedSlope)) <= 0.002);
  assert.ok(reg.rSquared > 0.9999);
});

test('formatStopwatch, mean inertia, and CSV export produce exact expected outputs', () => {
  assert.equal(formatStopwatch(0), '00:00.000');
  assert.equal(formatStopwatch(72.3456), '01:12.346');

  const tableA = computeTableACalculations([
    { msrCm: 2.5, vsc: 4 },
    { msrCm: 2.5, vsc: 4 },
    { msrCm: 2.5, vsc: 4 },
  ]);
  const demo = generateDemoDataset(tableA.radiusCm);
  const rows4 = buildTableBRowsForN1(4, demo, tableA.radiusCm);
  const meanI = computeMeanInertia(rows4);
  assert.ok(meanI !== null && Math.abs(meanI - TRUE_INERTIA_CGS) < 10);

  const csv = exportTablesToCsv(tableA, demo);
  assert.match(csv, /Table A: Radius of Axle/);
  assert.match(csv, /Table B: Determination of Moment of Inertia/);
  assert.match(csv, /Mean Moment of Inertia/);
});
