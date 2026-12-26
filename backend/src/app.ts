import express, { type NextFunction, type Request, type Response } from 'express';
import { createCorsMiddleware } from './middleware/cors.js';
import {
  ALLOWED_MASSES,
  ALLOWED_N1,
  AXLE_HEIGHT_CM,
  FRICTION_TORQUE_CGS,
  GRAVITY_CGS,
  TRUE_AXLE_DIAMETER_CM,
  TRUE_AXLE_RADIUS_CM,
  TRUE_INERTIA_CGS,
  VERNIER_LC_CM,
  buildTableBRowsForN1,
  computeLinearRegression,
  computeMeanInertia,
  computeMomentOfInertia,
  computeRunParameters,
  generateDemoDataset,
  round3,
  type AllowedMass,
  type AllowedN1,
  type TableBEntry,
} from './physics/flywheelPhysics.js';

function isPositiveFiniteNumber(value: unknown, min = 1e-6, max = 1e6): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isAllowedN1(value: unknown): value is AllowedN1 {
  return typeof value === 'number' && (ALLOWED_N1 as readonly number[]).includes(value);
}

function isAllowedMass(value: unknown): value is AllowedMass {
  return typeof value === 'number' && (ALLOWED_MASSES as readonly number[]).includes(value);
}

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline response hardening headers (omits X-Frame-Options for iframe preview compatibility)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();
  api.use(createCorsMiddleware());

  // Render health check endpoint
  api.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'flywheel-lab-backend',
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Apparatus constants and allowed parameter ranges
  api.get('/config', (_req: Request, res: Response) => {
    res.json({
      gravityCgs: GRAVITY_CGS,
      allowedN1: ALLOWED_N1,
      allowedMasses: ALLOWED_MASSES,
      vernierLeastCountCm: VERNIER_LC_CM,
      trueAxleDiameterCm: TRUE_AXLE_DIAMETER_CM,
      trueAxleRadiusCm: TRUE_AXLE_RADIUS_CM,
      trueInertiaCgs: TRUE_INERTIA_CGS,
      frictionTorqueCgs: FRICTION_TORQUE_CGS,
      axleHeightCm: AXLE_HEIGHT_CM,
    });
  });

  // Single-run derived energy-balance calculation (rounded to 3 decimal places)
  api.post('/calculate', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const { massG, n1, n2, t2, radiusCm } = body;
    if (
      !isPositiveFiniteNumber(massG, 1, 10000) ||
      !isPositiveFiniteNumber(n1, 1, 100) ||
      !isPositiveFiniteNumber(n2, 0.01, 10000) ||
      !isPositiveFiniteNumber(t2, 0.01, 3600) ||
      !isPositiveFiniteNumber(radiusCm, 0.05, 50)
    ) {
      res.status(400).json({
        error: 'Provide valid positive numeric values for massG, n1, n2, t2, and radiusCm.',
      });
      return;
    }

    const result = computeMomentOfInertia(massG, n1, n2, t2, radiusCm);
    if (!result) {
      res.status(400).json({ error: 'Unable to compute moment of inertia for the given inputs.' });
      return;
    }

    res.json(result);
  });

  // Analytical two-stage kinematics for a flywheel run
  api.post('/simulate', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const massG = body.massG;
    const n1 = body.n1;
    const radiusCm = body.radiusCm ?? TRUE_AXLE_RADIUS_CM;

    if (
      !isPositiveFiniteNumber(massG, 1, 10000) ||
      !isPositiveFiniteNumber(n1, 1, 100) ||
      !isPositiveFiniteNumber(radiusCm, 0.05, 50)
    ) {
      res.status(400).json({
        error: 'Provide valid positive numeric values for massG, n1, and optional radiusCm.',
      });
      return;
    }

    const params = computeRunParameters(massG, n1, radiusCm);
    res.json({
      ...params,
      fallHeightCm: round3(params.fallHeightCm),
      t1Sec: round3(params.t1Sec),
      omega0: round3(params.omega0),
      t2Sec: round3(params.t2Sec),
      n2Rev: round3(params.n2Rev),
      totalTimeSec: round3(params.totalTimeSec),
    });
  });

  // Analyze observation entries: compute Table B rows, mean I, and linear regressions per n1
  api.post('/analyze', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const radiusCm = body.radiusCm ?? TRUE_AXLE_RADIUS_CM;
    const rawEntries = body.entries;

    if (!isPositiveFiniteNumber(radiusCm, 0.05, 50)) {
      res.status(400).json({ error: 'radiusCm must be a valid positive number.' });
      return;
    }
    if (!Array.isArray(rawEntries) || rawEntries.length > 50) {
      res.status(400).json({ error: 'entries must be an array with at most 50 items.' });
      return;
    }

    const validEntries: TableBEntry[] = [];
    for (const item of rawEntries) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'Each entry must be an object.' });
        return;
      }
      const record = item as Record<string, unknown>;
      if (
        !isAllowedMass(record.massG) ||
        !isAllowedN1(record.n1) ||
        !isPositiveFiniteNumber(record.n2, 0.01, 10000) ||
        !isPositiveFiniteNumber(record.t2, 0.01, 3600)
      ) {
        res.status(400).json({
          error: 'Each entry requires allowed massG, allowed n1, and positive numeric n2 and t2.',
        });
        return;
      }
      validEntries.push({
        massG: record.massG,
        n1: record.n1,
        n2: record.n2,
        t2: record.t2,
      });
    }

    const groups = ALLOWED_N1.map((n1) => {
      const rows = buildTableBRowsForN1(n1, validEntries, radiusCm);
      const completed = rows.filter(
        (r) => r.n2 !== null && r.t2Sq !== null && r.ratioOnePlusN2N1 !== null,
      );
      return {
        n1,
        rows,
        meanInertia: computeMeanInertia(rows),
        regressionMassVsRatio: computeLinearRegression(
          completed.map((r) => ({ x: r.ratioOnePlusN2N1 as number, y: r.massG })),
        ),
        regressionN2VsT2Sq: computeLinearRegression(
          completed.map((r) => ({ x: r.t2Sq as number, y: r.n2 as number })),
        ),
      };
    });

    const allRows = groups.flatMap((g) => g.rows);
    res.json({
      radiusCm: round3(radiusCm),
      overallMeanInertia: computeMeanInertia(allRows),
      groups,
    });
  });

  // Deterministic reference dataset for quick classroom demonstration
  api.post('/demo-dataset', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const radiusCm =
      body && body.radiusCm !== undefined ? body.radiusCm : TRUE_AXLE_RADIUS_CM;
    if (!isPositiveFiniteNumber(radiusCm, 0.05, 50)) {
      res.status(400).json({ error: 'radiusCm must be a valid positive number.' });
      return;
    }
    res.json({
      radiusCm: round3(radiusCm),
      entries: generateDemoDataset(radiusCm),
    });
  });

  api.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api', api);

  // Handle malformed JSON payloads and unexpected server errors cleanly
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    console.error('[backend]', err.message);
    res.status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
      error: process.env.NODE_ENV === 'production' ? 'Internal server error.' : err.message,
    });
  });

  return app;
}
