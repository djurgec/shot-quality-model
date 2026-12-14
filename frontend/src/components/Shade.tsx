import {
  ARC_3_R,
  CORNER_3_TOP_Y,
  CORNER_3_X,
  FT,
  PAINT_HALF_W,
  PAINT_TOP_Y,
  RESTRICTED_R,
  VB_H,
  VB_W,
  locToSvg,
  type CategoryBounds,
  type PlayerBounds,
} from '../lib/court';

export type Allowed =
  | { kind: 'shot'; bounds: CategoryBounds }
  | { kind: 'player'; area: PlayerBounds; zones: string[] }
  | null;

/* The server truncates distance to whole feet before comparing it, so a limit
   of 8 ft really admits everything short of 9 ft. */
const outerRadius = (distMax: number) => (Math.floor(distMax) + 1) * FT;
const innerRadius = (distMin: number) => Math.ceil(distMin) * FT;

/* In a mask, white keeps the grey layer and black cuts a hole in it. */
const SHADED = '#fff';
const OPEN = '#000';

function ShotHole({ bounds: b }: { bounds: CategoryBounds }) {
  const topLeft = locToSvg(b.x_min, b.y_max);
  const hoop = locToSvg(0, 0);
  return (
    <>
      <clipPath id="shade-box">
        <rect x={topLeft.x} y={topLeft.y} width={b.x_max - b.x_min} height={b.y_max - b.y_min} />
      </clipPath>
      <g clipPath="url(#shade-box)">
        <circle cx={hoop.x} cy={hoop.y} r={outerRadius(b.dist_max)} fill={OPEN} />
        <circle cx={hoop.x} cy={hoop.y} r={innerRadius(b.dist_min)} fill={SHADED} />
      </g>
    </>
  );
}

function PlayerHole({ area, zones }: { area: PlayerBounds; zones: string[] }) {
  const fill = (zone: string) => (zones.includes(zone) ? OPEN : SHADED);
  const hoop = locToSvg(0, 0);
  const left = locToSvg(-area.x_abs_max, 0).x;
  const breakY = locToSvg(0, CORNER_3_TOP_Y).y;
  const bottom = locToSvg(0, area.y_min).y;
  const paint = locToSvg(-PAINT_HALF_W, PAINT_TOP_Y);
  return (
    <>
      <clipPath id="shade-box">
        <rect x={left} y={0} width={2 * area.x_abs_max} height={bottom} />
      </clipPath>
      <clipPath id="shade-reach">
        <circle cx={hoop.x} cy={hoop.y} r={outerRadius(area.dist_max)} />
      </clipPath>
      <g clipPath="url(#shade-box)">
        <g clipPath="url(#shade-reach)">
          {/* Painted outside-in, in the same precedence as classifyZone(). */}
          <rect width={VB_W} height={VB_H} fill={fill('Above the Break 3')} />
          <circle cx={hoop.x} cy={hoop.y} r={ARC_3_R * FT} fill={fill('Mid-Range')} />
          <rect
            x={locToSvg(-CORNER_3_X, 0).x}
            y={breakY}
            width={2 * CORNER_3_X}
            height={VB_H - breakY}
            fill={fill('Mid-Range')}
          />
          {[0, locToSvg(CORNER_3_X, 0).x].map((x) => (
            <rect
              key={x}
              x={x}
              y={breakY}
              width={locToSvg(-CORNER_3_X, 0).x}
              height={VB_H - breakY}
              fill={fill('Corner 3')}
            />
          ))}
          <rect
            x={paint.x}
            y={paint.y}
            width={2 * PAINT_HALF_W}
            height={VB_H - paint.y}
            fill={fill('In The Paint (Non-RA)')}
          />
          <circle cx={hoop.x} cy={hoop.y} r={RESTRICTED_R * FT} fill={fill('Restricted Area')} />
        </g>
      </g>
    </>
  );
}

/** Greys out every part of the court the current selection cannot read. */
export default function Shade({ allowed }: { allowed: Allowed }) {
  if (!allowed) return null;
  return (
    <g className="pointer-events-none" data-shade>
      <mask id="shade-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={VB_W} height={VB_H}>
        <rect width={VB_W} height={VB_H} fill={SHADED} />
        {allowed.kind === 'shot' ? (
          <ShotHole bounds={allowed.bounds} />
        ) : (
          <PlayerHole area={allowed.area} zones={allowed.zones} />
        )}
      </mask>
      <rect
        width={VB_W}
        height={VB_H}
        fill="var(--color-shade)"
        fillOpacity={0.74}
        mask="url(#shade-mask)"
      />
    </g>
  );
}
