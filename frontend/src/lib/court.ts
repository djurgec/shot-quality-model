/* Court geometry. Mirrors app/utils.py so the client can refuse a shot the
   server would refuse, and explain why, without a round trip. */

export const VB_W = 500;
export const VB_H = 470;
export const FT = 10; // one foot, in NBA location units (tenths of a foot)

export const BASKET = { x: 250, y: 417.5 };

export const locToSvg = (x: number, y: number) => ({ x: x + 250, y: 417.5 - y });
export const svgToLoc = (sx: number, sy: number) => ({ x: sx - 250, y: 417.5 - sy });

export const BASELINE_Y = -52.5;
export const SIDELINE_X = 250.0;
export const RESTRICTED_R = 4.0;
export const PAINT_HALF_W = 80.0;
export const PAINT_TOP_Y = 138.0;
export const CORNER_3_X = 220.0;
export const CORNER_3_TOP_Y = 87.5;
export const ARC_3_R = 23.75;
export const BACKCOURT_Y = 420.0;

export type Zone =
  | 'Restricted Area'
  | 'In The Paint (Non-RA)'
  | 'Mid-Range'
  | 'Above the Break 3'
  | 'Corner 3'
  | 'Backcourt';

export const PLAYER_ZONES: Zone[] = [
  'Restricted Area',
  'In The Paint (Non-RA)',
  'Mid-Range',
  'Above the Break 3',
  'Corner 3',
];

/** Distance in feet, as the NBA stats API measures it. */
export const distanceFt = (loc_x: number, loc_y: number) =>
  Math.hypot(loc_x, loc_y) / 10;

/** Mirrors classify_zone_player() in app/utils.py. */
export function classifyZone(loc_x: number, loc_y: number): Zone | null {
  if (loc_y < BASELINE_Y) return null;
  const r = distanceFt(loc_x, loc_y);

  if (loc_y <= CORNER_3_TOP_Y) {
    if (Math.abs(loc_x) >= CORNER_3_X) return 'Corner 3';
  } else if (r >= ARC_3_R) {
    return loc_y >= BACKCOURT_Y ? 'Backcourt' : 'Above the Break 3';
  }

  if (r < RESTRICTED_R) return 'Restricted Area';
  if (Math.abs(loc_x) <= PAINT_HALF_W && loc_y <= PAINT_TOP_Y) return 'In The Paint (Non-RA)';
  return 'Mid-Range';
}

/** Mirrors get_shot_value() in app/utils.py. */
export const shotValue = (zone: Zone | null) =>
  zone === 'Mid-Range' || zone === 'Restricted Area' || zone === 'In The Paint (Non-RA)' ? 2 : 3;

export const ZONE_PHRASE: Record<string, string> = {
  'Above the Break 3': 'beyond the arc',
  'Corner 3': 'in the corner',
  'Mid-Range': 'in the mid-range',
  'Restricted Area': 'at the rim',
  'In The Paint (Non-RA)': 'in the paint',
};

/* -- arcs ---------------------------------------------------------------- */

/** A polyline arc in court space, returned as an SVG path in viewBox space. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number, steps = 96) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    const p = locToSvg(cx + r * Math.cos(a), cy + r * Math.sin(a));
    d += (i === 0 ? 'M' : 'L') + p.x.toFixed(2) + ' ' + p.y.toFixed(2) + ' ';
  }
  return d.trim();
}

export const CORNER_X_UNITS = 22 * FT;
export const ARC_R_UNITS = 23.75 * FT;
/** Where the straight corner line gives way to the arc. */
export const ARC_JUNCTION_Y = Math.sqrt(ARC_R_UNITS ** 2 - CORNER_X_UNITS ** 2);

/* -- validity ------------------------------------------------------------ */

export interface CategoryBounds {
  dist_min: number;
  dist_max: number;
  x_min: number;
  x_max: number;
  y_min: number;
  y_max: number;
  n: number;
}

export interface PlayerBounds {
  y_min: number;
  x_abs_max: number;
  dist_max: number;
}

export interface PlayerEntry {
  name: string;
  zones: string[];
}

export type Bounds = Record<string, CategoryBounds>;
export type Roster = Record<string, PlayerEntry>;

export const MOVING_CATEGORIES = new Set(['Dunk', 'Layup', 'Jump Shot']);

export interface Spot {
  loc_x: number;
  loc_y: number;
  svgX: number;
  svgY: number;
  dist: number;
}

export function makeSpot(loc_x: number, loc_y: number): Spot {
  const p = locToSvg(loc_x, loc_y);
  return { loc_x, loc_y, svgX: p.x, svgY: p.y, dist: distanceFt(loc_x, loc_y) };
}

/** Why a spot is not available. */
export type Refusal = { reason: string } | null;

/** The NBA stats API truncates shot distance to whole feet; so does the model. */
export const distanceBucket = (dist: number) => Math.floor(dist);

export function refuseShot(b: CategoryBounds | undefined, cat: string, s: Spot): Refusal {
  if (!b) return { reason: `No bounds recorded for ${cat}.` };
  const d = distanceBucket(s.dist);
  if (d < b.dist_min)
    return { reason: `A ${cat.toLowerCase()} is never taken closer than ${b.dist_min.toFixed(0)} ft.` };
  if (d > b.dist_max)
    return { reason: `A ${cat.toLowerCase()} is never taken beyond ${b.dist_max.toFixed(0)} ft. That spot is ${s.dist.toFixed(1)} ft out.` };
  if (s.loc_x < b.x_min || s.loc_x > b.x_max || s.loc_y < b.y_min || s.loc_y > b.y_max)
    return { reason: `No ${cat.toLowerCase()} in the training data was taken from there.` };
  return null;
}

export function refusePlayer(
  pb: PlayerBounds,
  entry: PlayerEntry | undefined,
  s: Spot,
): Refusal {
  if (!entry) return { reason: 'Choose a player first.' };
  if (s.loc_y < pb.y_min || Math.abs(s.loc_x) > pb.x_abs_max || distanceBucket(s.dist) > pb.dist_max)
    return { reason: `That spot is outside the charted floor (${s.dist.toFixed(1)} ft out).` };
  const zone = classifyZone(s.loc_x, s.loc_y);
  if (!zone) return { reason: 'That spot is behind the baseline.' };
  if (!entry.zones.includes(zone))
    return { reason: `${entry.name} has too few shots ${ZONE_PHRASE[zone] ?? 'from there'} to chart.` };
  return null;
}
