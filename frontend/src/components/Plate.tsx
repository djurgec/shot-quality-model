import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARC_JUNCTION_Y,
  ARC_R_UNITS,
  BASELINE_Y,
  CORNER_X_UNITS,
  FT,
  SIDELINE_X,
  arcPath,
  locToSvg,
  svgToLoc,
  type Spot,
} from '../lib/court';
import Shade, { type Allowed } from './Shade';

/* Court lines are drawn in court units so they scale with the plate. Overlay
   marks use multiples of `u` — one screen pixel in viewBox units — so they
   hold their size at any width. */
const VB = { x: -16, y: -14, w: 532, h: 498 };

/** Arrow-key step: one foot, or five with Shift. */
const STEP = FT;
const STEP_FAST = 5 * FT;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface PlateProps {
  allowed: Allowed;
  spot: Spot | null;
  refused: Spot | null;
  readout: string | null;
  armed: boolean;
  onPick: (loc_x: number, loc_y: number) => void;
  onHover: (spot: Spot | null) => void;
}

export default function Plate({ allowed, spot, refused, readout, armed, onPick, onHover }: PlateProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(1);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [keyboard, setKeyboard] = useState(false);

  const u = Math.min(1.5, Math.max(0.7, 1 / scale));

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const measure = () => {
      const w = svg.getBoundingClientRect().width;
      if (w > 0) setScale(w / VB.w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  const toLoc = useCallback((clientX: number, clientY: number) => {
    const svg = ref.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return svgToLoc(p.x, p.y);
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      setKeyboard(false);
      const loc = toLoc(e.clientX, e.clientY);
      if (loc) onPick(loc.x, loc.y);
    },
    [onPick, toLoc],
  );

  const handleMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const loc = toLoc(e.clientX, e.clientY);
      if (!loc) return;
      const p = locToSvg(loc.x, loc.y);
      onHover({
        loc_x: loc.x,
        loc_y: loc.y,
        svgX: p.x,
        svgY: p.y,
        dist: Math.hypot(loc.x, loc.y) / 10,
      });
    },
    [onHover, toLoc],
  );

  const seed = useCallback(
    () => (spot ? { x: spot.loc_x, y: spot.loc_y } : { x: 0, y: 15 * FT }),
    [spot],
  );

  const handleKey = useCallback(
    (e: React.KeyboardEvent<SVGSVGElement>) => {
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
      };
      if (e.key in moves) {
        e.preventDefault();
        setKeyboard(true);
        const [dx, dy] = moves[e.key];
        const d = e.shiftKey ? STEP_FAST : STEP;
        setCursor((c) => {
          const from = c ?? seed();
          return {
            x: clamp(from.x + dx * d, -SIDELINE_X, SIDELINE_X),
            y: clamp(from.y + dy * d, BASELINE_Y, 417.5),
          };
        });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setKeyboard(true);
        const at = cursor ?? seed();
        setCursor(at);
        onPick(at.x, at.y);
      }
    },
    [cursor, onPick, seed],
  );

  const cursorAt = keyboard && cursor ? locToSvg(cursor.x, cursor.y) : null;

  const leaderLeft = spot !== null && spot.svgX > 360;
  const ring = 23 * u;
  const lead = 78 * u;

  return (
    <svg
      ref={ref}
      id="court"
      viewBox={VB.x + ' ' + VB.y + ' ' + VB.w + ' ' + VB.h}
      preserveAspectRatio="xMidYMid meet"
      className="block h-auto w-full max-w-full select-none lg:h-full lg:w-auto"
      style={{ cursor: armed ? 'crosshair' : 'default' }}
      role="group"
      tabIndex={0}
      aria-label="NBA half court. Click any spot to read it, or walk it with the arrow keys — one foot a press, five with Shift — and read a spot with Enter."
      onClick={handleClick}
      onMouseMove={handleMove}
      onMouseLeave={() => onHover(null)}
      onKeyDown={handleKey}
      onBlur={() => setKeyboard(false)}
    >
      <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="var(--color-enamel)" />

      <g
        className="pointer-events-none"
        fill="none"
        stroke="var(--color-cream)"
        strokeOpacity={0.62}
        strokeWidth={1.6 * u}
      >
        <rect x="1" y="1" width="498" height="468" />
        <rect
          x={locToSvg(-8 * FT, 0).x}
          y={locToSvg(0, 13.75 * FT).y}
          width={16 * FT}
          height={(13.75 + 5.25) * FT}
        />
        <circle cx={locToSvg(0, 13.75 * FT).x} cy={locToSvg(0, 13.75 * FT).y} r={6 * FT} />
        {[-1, 1].map((sgn) => (
          <line
            key={sgn}
            x1={locToSvg(sgn * CORNER_X_UNITS, -5.25 * FT).x}
            y1={locToSvg(sgn * CORNER_X_UNITS, -5.25 * FT).y}
            x2={locToSvg(sgn * CORNER_X_UNITS, ARC_JUNCTION_Y).x}
            y2={locToSvg(sgn * CORNER_X_UNITS, ARC_JUNCTION_Y).y}
          />
        ))}
        <path
          d={arcPath(
            0,
            0,
            ARC_R_UNITS,
            Math.atan2(ARC_JUNCTION_Y, CORNER_X_UNITS),
            Math.atan2(ARC_JUNCTION_Y, -CORNER_X_UNITS),
          )}
        />
        {/* the restricted area: a 4 ft arc on the hoop, legs down to the baseline */}
        <path d={arcPath(0, 0, 4 * FT, 0, Math.PI)} />
        {[-1, 1].map((sgn) => (
          <line
            key={'ra' + sgn}
            x1={locToSvg(sgn * 4 * FT, 0).x}
            y1={locToSvg(sgn * 4 * FT, 0).y}
            x2={locToSvg(sgn * 4 * FT, -1.25 * FT).x}
            y2={locToSvg(sgn * 4 * FT, -1.25 * FT).y}
          />
        ))}
        <line
          x1={locToSvg(-3 * FT, -1.25 * FT).x}
          y1={locToSvg(-3 * FT, -1.25 * FT).y}
          x2={locToSvg(3 * FT, -1.25 * FT).x}
          y2={locToSvg(3 * FT, -1.25 * FT).y}
        />
        <circle cx={locToSvg(0, 0).x} cy={locToSvg(0, 0).y} r={0.75 * FT} />
        <line
          x1={locToSvg(0, -1.25 * FT).x}
          y1={locToSvg(0, -1.25 * FT).y}
          x2={locToSvg(0, 0.75 * FT).x}
          y2={locToSvg(0, 0.75 * FT).y}
        />
        <path d={arcPath(0, 417.5, 6 * FT, Math.PI, 2 * Math.PI)} />
      </g>

      <Shade allowed={allowed} />

      {/* keyboard cursor: dashed, since the spot is not committed yet */}
      {cursorAt && (
        <circle
          className="pointer-events-none"
          data-testid="cursor"
          cx={cursorAt.x}
          cy={cursorAt.y}
          r={ring}
          fill="none"
          stroke="var(--color-cream)"
          strokeWidth={1.6 * u}
          strokeDasharray={3 * u + ' ' + 4 * u}
        />
      )}

      {/* the selected spot */}
      {spot && (
        <g className="pointer-events-none" data-testid="spot">
          <circle cx={spot.svgX} cy={spot.svgY} r={7 * u} fill="var(--color-brass)" />
          <circle
            cx={spot.svgX}
            cy={spot.svgY}
            r={ring}
            fill="none"
            stroke="var(--color-brass)"
            strokeWidth={2.4 * u}
          />
          <line
            x1={leaderLeft ? spot.svgX - ring : spot.svgX + ring}
            y1={spot.svgY}
            x2={leaderLeft ? spot.svgX - lead : spot.svgX + lead}
            y2={spot.svgY}
            stroke="var(--color-brass)"
            strokeWidth={1.6 * u}
          />
        </g>
      )}

      {/* a spot the current selection cannot read */}
      {refused && (
        <g className="pointer-events-none resolve" data-testid="refused-mark">
          <circle
            cx={refused.svgX}
            cy={refused.svgY}
            r={13 * u}
            fill="none"
            stroke="var(--color-cream)"
            strokeWidth={2.2 * u}
          />
          <line
            x1={refused.svgX - 9.2 * u}
            y1={refused.svgY + 9.2 * u}
            x2={refused.svgX + 9.2 * u}
            y2={refused.svgY - 9.2 * u}
            stroke="var(--color-cream)"
            strokeWidth={2.2 * u}
          />
        </g>
      )}

      {/* cursor readout, in the margin below the baseline */}
      {readout && (
        <text
          x={500}
          y={470 + 10 * u}
          textAnchor="end"
          fill="var(--color-patina)"
          fontSize={11 * u}
          fontWeight="700"
          letterSpacing={1.6 * u}
          className="pointer-events-none"
        >
          {readout}
        </text>
      )}
    </svg>
  );
}
