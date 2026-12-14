import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, loadShared, predictPlayer, predictShot } from './lib/api';
import {
  MOVING_CATEGORIES,
  classifyZone,
  makeSpot,
  refusePlayer,
  refuseShot,
  type Bounds,
  type PlayerBounds,
  type Roster,
  type Spot,
  type Zone,
} from './lib/court';
import Plate from './components/Plate';
import type { Allowed } from './components/Shade';
import Directory, { type Reading } from './components/Directory';
import {
  ModeToggle,
  MovementToggle,
  PlayerIndex,
  ShotTypes,
  type PlayerOption,
} from './components/Controls';

type Mode = 'shot' | 'player';

const EMPTY_SHOT = 'Choose a shot type, then choose any spot on the court.';
const EMPTY_PLAYER = 'Search for a player, then choose any spot on the court.';
const PICK_SPOT = 'Choose any spot on the court and the board reads it.';

/* The board lands on a reading rather than an empty directory. */
const LANDING_CATEGORY = 'Jump Shot';
const LANDING_SPOT = { x: 0, y: 250 };

export default function App() {
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [playerBounds, setPlayerBounds] = useState<PlayerBounds | null>(null);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>('shot');
  const [category, setCategory] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [player, setPlayer] = useState<PlayerOption | null>(null);

  const [spot, setSpot] = useState<Spot | null>(null);
  const [refused, setRefused] = useState<Spot | null>(null);
  const [hover, setHover] = useState<Spot | null>(null);
  const [reading, setReading] = useState<Reading>({
    kind: 'empty',
    title: 'The board is empty',
    prompt: EMPTY_SHOT,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [waking, setWaking] = useState(false);

  const requestId = useRef(0);
  const landed = useRef(false);

  /* -- data ------------------------------------------------------------- */
  useEffect(() => {
    let live = true;
    Promise.all([
      loadShared<Bounds>('bounds.json'),
      loadShared<PlayerBounds>('player_bounds.json'),
      loadShared<Roster>('player_zones.json'),
    ])
      .then(([b, pb, r]) => {
        if (!live) return;
        setBounds(b);
        setPlayerBounds(pb);
        setRoster(r);
      })
      .catch(() =>
        live &&
        setLoadError(
          'Could not load the court data from /shared/. Serve the app through the API container ' +
            '(docker compose up) rather than opening the file directly.',
        ),
      );
    return () => {
      live = false;
    };
  }, []);

  const categories = useMemo(
    () => (bounds ? Object.keys(bounds).filter((k) => !k.startsWith('_')).sort() : []),
    [bounds],
  );

  const landing = useMemo(
    () =>
      categories.length === 0
        ? null
        : categories.includes(LANDING_CATEGORY)
          ? LANDING_CATEGORY
          : categories[0],
    [categories],
  );

  const players: PlayerOption[] = useMemo(
    () =>
      roster
        ? Object.entries(roster)
            .map(([id, info]) => ({ id: Number(id), name: info.name }))
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [roster],
  );

  const armed = mode === 'shot' ? category !== null : player !== null;

  const allowed = useMemo<Allowed>(() => {
    if (mode === 'shot') {
      const b = category ? bounds?.[category] : undefined;
      return b ? { kind: 'shot', bounds: b } : null;
    }
    const entry = player ? roster?.[String(player.id)] : undefined;
    return entry && playerBounds
      ? { kind: 'player', area: playerBounds, zones: entry.zones }
      : null;
  }, [mode, category, player, bounds, playerBounds, roster]);

  /* -- reading a spot ---------------------------------------------------- */
  const read = useCallback(
    async (s: Spot, opts: { mode: Mode; category: string | null; moving: boolean; player: PlayerOption | null }) => {
      const id = ++requestId.current;
      setLoading(true);
      const slow = window.setTimeout(() => id === requestId.current && setWaking(true), 4000);
      const zone = (classifyZone(s.loc_x, s.loc_y) ?? 'Mid-Range') as Zone;
      try {
        if (opts.mode === 'shot' && opts.category) {
          const result = await predictShot(s.loc_x, s.loc_y, opts.category, opts.moving);
          if (id !== requestId.current) return;
          setReading({
            kind: 'shot',
            zone,
            dist: s.dist,
            category: opts.category,
            moving: MOVING_CATEGORIES.has(opts.category) ? opts.moving : null,
            result,
          });
        } else if (opts.mode === 'player' && opts.player) {
          const result = await predictPlayer(s.loc_x, s.loc_y, opts.player.id);
          if (id !== requestId.current) return;
          setReading({ kind: 'player', zone, dist: s.dist, player: opts.player.name, result });
        }
      } catch (err) {
        if (id !== requestId.current) return;
        const e = err as ApiError;
        setReading({
          kind: 'error',
          title:
            e.kind === 'down'
              ? 'The model is not answering'
              : e.kind === 'invalid'
                ? 'Nothing charted there'
                : 'The reading failed',
          message: e.message,
        });
      } finally {
        window.clearTimeout(slow);
        if (id === requestId.current) {
          setLoading(false);
          setWaking(false);
        }
      }
    },
    [],
  );

  /* -- the landing reading --------------------------------------------- */
  useEffect(() => {
    if (landing === null || landed.current) return;
    landed.current = true;
    setCategory(landing);
    const s = makeSpot(LANDING_SPOT.x, LANDING_SPOT.y);
    if (bounds && refuseShot(bounds[landing], landing, s) === null) {
      setSpot(s);
      void read(s, { mode: 'shot', category: landing, moving: false, player: null });
    } else {
      setReading({ kind: 'empty', title: landing, prompt: PICK_SPOT });
    }
  }, [landing, bounds, read]);

  const onPick = useCallback(
    (loc_x: number, loc_y: number) => {
      if (!bounds || !playerBounds || !roster) return;
      const s = makeSpot(loc_x, loc_y);

      /* A refusal keeps the reading already on the board and marks the spot. */
      const refuse = (reason: string, prompt: string) => {
        setRefused(s);
        if (reading.kind === 'shot' || reading.kind === 'player') setNotice(reason);
        else {
          setNotice(null);
          setReading({ kind: 'refused', reason, prompt });
        }
      };

      if (mode === 'shot') {
        if (!category) return refuse('No shot type is selected yet.', EMPTY_SHOT);
        const no = refuseShot(bounds[category], category, s);
        if (no) return refuse(no.reason, 'Choose a spot inside the charted floor.');
      } else {
        if (!player) return refuse('No player is selected yet.', EMPTY_PLAYER);
        const no = refusePlayer(playerBounds, roster[String(player.id)], s);
        if (no) return refuse(no.reason, 'Choose a spot inside the charted floor.');
      }

      setRefused(null);
      setNotice(null);
      setSpot(s);
      void read(s, { mode, category, moving, player });
    },
    [bounds, playerBounds, roster, mode, category, moving, player, reading.kind, read],
  );

  /* A selection change keeps the current spot where it is still valid. */
  const reselect = useCallback(
    (next: { mode?: Mode; category?: string | null; moving?: boolean; player?: PlayerOption | null }) => {
      const m = next.mode ?? mode;
      const c =
        next.category !== undefined
          ? next.category
          : m === mode
            ? category
            : m === 'shot'
              ? landing
              : null;
      const mv = next.moving ?? (next.category !== undefined ? false : moving);
      const p = next.player !== undefined ? next.player : m === mode ? player : null;

      setMode(m);
      setCategory(c);
      setMoving(mv);
      setPlayer(p);
      setRefused(null);
      setNotice(null);

      const armedNext = m === 'shot' ? c !== null : p !== null;
      if (!armedNext) {
        setSpot(null);
        setReading({
          kind: 'empty',
          title: 'The board is empty',
          prompt: m === 'shot' ? EMPTY_SHOT : EMPTY_PLAYER,
        });
        return;
      }
      const title = m === 'shot' ? (c as string) : p!.name;
      if (!spot || !bounds || !playerBounds || !roster) {
        setReading({ kind: 'empty', title, prompt: PICK_SPOT });
        return;
      }

      const no =
        m === 'shot'
          ? refuseShot(bounds[c as string], c as string, spot)
          : refusePlayer(playerBounds, roster[String(p!.id)], spot);

      if (no) {
        /* Marked rather than silently dropped. */
        setSpot(null);
        setRefused(spot);
        setReading({ kind: 'refused', reason: no.reason, prompt: 'Choose another spot on the court.' });
        return;
      }
      void read(spot, { mode: m, category: c, moving: mv, player: p });
    },
    [mode, category, moving, player, spot, bounds, playerBounds, roster, landing, read],
  );

  const readout = hover
    ? 'X ' + Math.round(hover.loc_x) + ' · Y ' + Math.round(hover.loc_y) + ' · ' + hover.dist.toFixed(1) + ' FT'
    : null;

  /* The court is visual only, so each reading is also announced as a sentence. */
  const spoken = useMemo(() => {
    if (notice) return notice;
    switch (reading.kind) {
      case 'shot':
        return (
          reading.zone + ', ' + reading.category + ', ' + reading.dist.toFixed(1) + ' feet: ' +
          reading.result.xPts.toFixed(2) + ' expected points, ' +
          (reading.result.xFg * 100).toFixed(1) + ' percent. ' + reading.result.quality + '.'
        );
      case 'player':
        return (
          reading.player + ', ' + reading.zone + ': ' + (reading.result.xFg * 100).toFixed(1) +
          ' percent against a league average of ' + (reading.result.avg_xFg * 100).toFixed(1) +
          ' percent. ' + reading.result.message + '.'
        );
      case 'refused':
        return reading.reason;
      case 'error':
        /* Spoken assertively by `alerted` below. */
        return '';
      default:
        return '';
    }
  }, [reading, notice]);

  /* Assertive: a failed request leaves stale figures on screen, so it has to
     interrupt rather than queue behind the current reading. */
  const alerted =
    reading.kind === 'error' ? reading.title + '. ' + reading.message : '';

  if (loadError) {
    return (
      <main className="mx-auto max-w-[62ch] px-6 py-24">
        <h1 className="text-[15px] font-bold tracking-[0.24em] text-patina uppercase">
          The board cannot be drawn
        </h1>
        <p role="alert" className="mt-5 text-[15px] leading-relaxed text-cream">
          {loadError}
        </p>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b-2 border-seam px-6 py-5 lg:px-13">
        <h1 className="text-[22px] leading-none font-bold tracking-[0.3em] text-cream uppercase lg:text-[30px]">
          NBA Shot Quality
        </h1>
      </header>

      <div className="board min-h-0 flex-1">
        {/* Mode stays pinned; only the entries below it scroll. */}
        <nav className="flex min-h-0 flex-col border-b border-seam lg:border-r lg:border-b-0 lg:py-5">
          <div className="shrink-0">
            <ModeToggle mode={mode} onMode={(m) => reselect({ mode: m })} />
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-t border-seam lg:mt-5 lg:pt-5">
            {mode === 'shot' ? (
              <div className="min-h-0 flex-1 lg:overflow-y-auto">
                <ShotTypes
                  categories={categories}
                  category={category}
                  onCategory={(c) => reselect({ category: c })}
                />
                {category && MOVING_CATEGORIES.has(category) && (
                  <div className="border-t border-seam lg:mt-5 lg:pt-5">
                    <MovementToggle moving={moving} onMoving={(v) => reselect({ moving: v })} />
                  </div>
                )}
              </div>
            ) : (
              <PlayerIndex
                players={players}
                player={player}
                onPlayer={(p) => reselect({ player: p })}
              />
            )}
          </div>
        </nav>

        <section className="flex min-h-0 items-center justify-center border-b border-seam px-6 py-6 lg:border-r lg:border-b-0">
          <Plate
            allowed={allowed}
            spot={spot}
            refused={refused}
            readout={readout}
            armed={armed}
            onPick={onPick}
            onHover={setHover}
          />
        </section>

        <aside className="min-h-0 overflow-y-auto px-7 py-7 lg:px-9">
          <Directory reading={reading} loading={loading} waking={waking} notice={notice} />
        </aside>
      </div>

      {/* Both regions stay mounted: a live region created in the same tick as
          its text is announced unreliably. */}
      <p className="sr-only" role="status" aria-live="polite">
        {spoken}
      </p>
      <p className="sr-only" role="alert" aria-live="assertive">
        {alerted}
      </p>
    </div>
  );
}
