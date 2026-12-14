import type { PlayerResult, ShotResult } from '../lib/api';
import { ZONE_PHRASE, type Zone } from '../lib/court';
import { Line, verdict } from './Parts';
import { Struck } from './Icons';

export type Reading =
  | { kind: 'empty'; title: string; prompt: string }
  | { kind: 'refused'; reason: string; prompt: string }
  | { kind: 'error'; title: string; message: string }
  | {
      kind: 'shot';
      zone: Zone;
      dist: number;
      category: string;
      moving: boolean | null;
      result: ShotResult;
    }
  | {
      kind: 'player';
      zone: Zone;
      dist: number;
      player: string;
      result: PlayerResult;
    };

/** What the panel is currently reporting on. */
function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2
      data-testid="panel-title"
      className="text-[14px] font-bold tracking-[0.24em] text-patina uppercase"
    >
      {children}
    </h2>
  );
}

function Figure({
  value,
  unit,
  dim,
}: {
  value: string;
  unit: string;
  dim: boolean;
}) {
  return (
    <>
      <div
        data-testid="magnitude"
        className={
          'mt-2.5 text-[64px] leading-[0.86] font-bold tracking-[-0.01em] text-cream ' +
          'transition-opacity duration-200 lg:text-[96px] ' +
          (dim ? 'opacity-40' : 'opacity-100')
        }
      >
        {value}
      </div>
      <div className="mt-2.5 text-[12px] font-bold tracking-[0.24em] text-brass uppercase">
        {unit}
      </div>
    </>
  );
}

export default function Directory({
  reading,
  loading,
  waking,
  notice,
}: {
  reading: Reading;
  loading: boolean;
  waking: boolean;
  notice: string | null;
}) {
  /* Placed after the reading at lg+ so a refusal does not shift the figures it
     keeps. Stacked, it moves to the top: below lg the directory sits under the
     court, where a notice after the rows would land off-screen from the tap
     that caused it. One element either way, so the live region fires once. */
  const noticeLine = notice ? (
    <p
      role="status"
      data-testid="notice"
      className={
        'resolve flex items-start gap-2.5 text-[13.5px] leading-relaxed text-cream ' +
        'max-lg:order-first max-lg:mb-7 max-lg:border-b-2 max-lg:pb-4 ' +
        'lg:mt-8 lg:border-t-2 lg:pt-4 border-cream'
      }
    >
      <Struck size={15} className="mt-[2px] shrink-0 text-cream" />
      <span>{notice}</span>
    </p>
  ) : null;

  /* Empty, refused and error states keep the ruled rows with em-dash figures,
     so the panel reads as waiting rather than unbuilt. */
  if (reading.kind !== 'shot' && reading.kind !== 'player') {
    const refused = reading.kind === 'refused';
    const title = refused ? 'Nothing charted there' : reading.title;
    const body = refused
      ? reading.reason
      : reading.kind === 'error'
        ? reading.message
        : reading.prompt;
    return (
      <div className="flex h-full flex-col">
        <Heading>{title}</Heading>
        <p
          className={
            'mt-4 flex items-start gap-2.5 text-[14px] leading-relaxed text-cream ' +
            (refused ? 'resolve' : '')
          }
        >
          {refused && <Struck size={15} className="mt-[3px] shrink-0 text-cream" />}
          <span>{body}</span>
        </p>
        {refused && <p className="mt-3 text-[14px] leading-relaxed text-patina">{reading.prompt}</p>}
        <div className="mt-8">
          {['Expected FG%', 'Distance', 'Shot value', 'Grade'].map((label, i) => (
            <Line key={label} label={label} row={i} value={<span className="text-patina">—</span>} />
          ))}
        </div>
        {noticeLine}
      </div>
    );
  }

  const status = waking ? 'Waking the server' : loading ? 'Reading' : null;

  if (reading.kind === 'shot') {
    const { result, zone, dist, category, moving } = reading;
    return (
      <div className="flex h-full flex-col">
        <Heading>{zone}</Heading>
        <Figure value={result.xPts.toFixed(2)} unit="Expected points" dim={loading} />
        <div className="written mt-8" key={zone + dist + category + String(moving)}>
          <Line label="Expected FG%" value={(result.xFg * 100).toFixed(1) + '%'} testId="xfg" row={0} />
          <Line label="Distance" value={dist.toFixed(1) + ' ft'} testId="distance" row={1} />
          <Line label="Shot value" value={zone.includes('3') ? '3 pts' : '2 pts'} row={2} />
          <Line
            label="Shot type"
            value={category + (moving === null ? '' : moving ? ' · moving' : ' · set')}
            testId="shot-type"
            row={3}
          />
          <Line label="Grade" value={result.quality} testId="grade" row={4} />
        </div>
        {status && <p className="cap mt-4 text-patina">{status}</p>}
        {noticeLine}
      </div>
    );
  }

  const { result, zone, dist, player } = reading;
  const deltaPct = result.delta * 100;
  const sign = deltaPct > 0 ? '+' : deltaPct < 0 ? '−' : '';
  return (
    <div className="flex h-full flex-col">
      <Heading>{player}</Heading>
      <p className="mt-1.5 text-[13px] text-patina">
        {zone} · {ZONE_PHRASE[zone] ?? ''}
      </p>
      <Figure
        value={sign + Math.abs(deltaPct).toFixed(1) + '%'}
        unit="FG% against league average"
        dim={loading}
      />
      <div className="written mt-8" key={player + zone + dist}>
        <Line label={player} value={(result.xFg * 100).toFixed(1) + '%'} testId="player-xfg" row={0} />
        <Line
          label="League average here"
          value={(result.avg_xFg * 100).toFixed(1) + '%'}
          testId="league-xfg"
          row={1}
        />
        <Line label="Distance" value={dist.toFixed(1) + ' ft'} testId="distance" row={2} />
        <Line label="Grade" value={verdict(result.descriptor)} testId="grade" row={3} />
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-patina">{result.message}.</p>
      {status && <p className="cap mt-3 text-patina">{status}</p>}
      {noticeLine}
    </div>
  );
}
