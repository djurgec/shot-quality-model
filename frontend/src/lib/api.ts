export interface ShotResult {
  xFg: number;
  xPts: number;
  quality: string;
}

export interface PlayerResult {
  xFg: number;
  avg_xFg: number;
  delta: number;
  descriptor: string;
  message: string;
}

export type ApiErrorKind = 'down' | 'invalid' | 'server';

export class ApiError extends Error {
  kind: ApiErrorKind;
  constructor(kind: ApiErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.name = 'ApiError';
  }
}

const DOWN_MESSAGE =
  'Can’t reach the model API. If this is the hosted demo the server may still be ' +
  'starting — give it a moment and try again. Running it locally, check that the ' +
  'container is up (docker compose up).';

async function post<T>(url: string, payload: unknown): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError('down', DOWN_MESSAGE);
  }

  if (resp.status === 422) {
    let detail = 'That shot isn’t valid.';
    try {
      const j = await resp.json();
      if (typeof j.detail === 'string') detail = j.detail;
      else if (Array.isArray(j.detail) && j.detail.length)
        detail = j.detail.map((d: { msg: string }) => d.msg).join('; ');
    } catch {
      /* keep the default */
    }
    throw new ApiError('invalid', detail);
  }

  if (!resp.ok) throw new ApiError('server', `The API returned an error (HTTP ${resp.status}).`);
  return resp.json() as Promise<T>;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export const predictShot = (
  loc_x: number,
  loc_y: number,
  shot_category: string,
  is_moving: boolean,
) =>
  post<ShotResult>('/api/predict/shot', {
    loc_x: round2(loc_x),
    loc_y: round2(loc_y),
    shot_category,
    is_moving,
  });

export const predictPlayer = (loc_x: number, loc_y: number, player_id: number) =>
  post<PlayerResult>('/api/predict/player', {
    loc_x: round2(loc_x),
    loc_y: round2(loc_y),
    player_id,
  });

/** Static data served alongside the API. */
export async function loadShared<T>(name: string): Promise<T> {
  const resp = await fetch(`/shared/${name}`, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json() as Promise<T>;
}
