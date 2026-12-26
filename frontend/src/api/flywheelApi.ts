import type {
  RegressionResult,
  RunParameters,
  TableBComputedRow,
  TableBEntry,
} from '../physics/flywheelPhysics';

// Trim trailing slashes so `${API_BASE_URL}/api/...` never produces double slashes.
// When empty, requests go to same-origin `/api/...` (works with Vite dev proxy and AI Studio).
const rawBaseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
export const API_BASE_URL = rawBaseUrl.trim().replace(/\/+$/, '');

function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildApiUrl(path), {
      ...init,
      signal: controller.signal,
      mode: 'cors',
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const body = (await response.json()) as { error?: string };
        if (body && typeof body.error === 'string') message = body.error;
      } catch {
        // Ignore non-JSON error responses
      }
      throw new Error(message);
    }

    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface BackendHealth {
  status: string;
  service: string;
  uptimeSec: number;
  timestamp: string;
}

export interface AnalysisGroup {
  n1: number;
  rows: TableBComputedRow[];
  meanInertia: number | null;
  regressionMassVsRatio: RegressionResult | null;
  regressionN2VsT2Sq: RegressionResult | null;
}

export interface AnalysisResponse {
  radiusCm: number;
  overallMeanInertia: number | null;
  groups: AnalysisGroup[];
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  return requestJson<BackendHealth>('/api/health', { method: 'GET' });
}

export async function fetchRunSimulation(
  massG: number,
  n1: number,
  radiusCm: number,
): Promise<RunParameters> {
  return requestJson<RunParameters>('/api/simulate', {
    method: 'POST',
    body: JSON.stringify({ massG, n1, radiusCm }),
  });
}

export async function fetchDemoDataset(radiusCm: number): Promise<TableBEntry[]> {
  const data = await requestJson<{ radiusCm: number; entries: TableBEntry[] }>(
    '/api/demo-dataset',
    {
      method: 'POST',
      body: JSON.stringify({ radiusCm }),
    },
  );
  return data.entries;
}

export async function fetchAnalysis(
  entries: TableBEntry[],
  radiusCm: number,
): Promise<AnalysisResponse> {
  return requestJson<AnalysisResponse>('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ entries, radiusCm }),
  });
}
