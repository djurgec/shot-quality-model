import { useEffect, useMemo, useRef, useState } from 'react';
import { Close, Search } from './Icons';

export interface PlayerOption {
  id: number;
  name: string;
}

const entry =
  'block shrink-0 cursor-pointer px-5 py-2.5 text-left text-[13px] tracking-[0.17em] ' +
  'whitespace-nowrap uppercase transition-colors duration-150 lg:w-full lg:px-6';
const entryOpen = 'bg-brass font-bold text-enamel';
const entryShut = 'text-patina hover:text-cream';

/** Marked but not open: weight plus a rule under the word. */
const marked = 'font-bold text-cream';
const unmarked = 'text-patina hover:text-cream';
const rule = (on: boolean) => (on ? 'border-b-2 border-cream pb-[3px]' : '');

export function ModeToggle({
  mode,
  onMode,
}: {
  mode: 'shot' | 'player';
  onMode: (m: 'shot' | 'player') => void;
}) {
  return (
    <div className="flex lg:block" role="tablist" aria-label="Reading mode">
      {(['shot', 'player'] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="tab"
          id={'mode-' + m}
          aria-selected={mode === m}
          onClick={() => onMode(m)}
          className={entry + ' flex-1 lg:flex-none ' + (mode === m ? marked : unmarked)}
        >
          <span className={rule(mode === m)}>{m === 'shot' ? 'By shot type' : 'By player'}</span>
        </button>
      ))}
    </div>
  );
}

export function ShotTypes({
  categories,
  category,
  onCategory,
}: {
  categories: string[];
  category: string | null;
  onCategory: (c: string) => void;
}) {
  const open = useRef<HTMLButtonElement>(null);

  /* Below lg the rail scrolls horizontally, so the open entry can sit off the
     end of it. */
  useEffect(() => {
    open.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [category]);

  return (
    <div className="strip flex overflow-x-auto lg:block lg:overflow-x-visible" id="categoryButtons">
      {categories.map((c) => (
        <button
          key={c}
          ref={category === c ? open : undefined}
          type="button"
          aria-pressed={category === c}
          onClick={() => onCategory(c)}
          className={entry + ' ' + (category === c ? entryOpen : entryShut)}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

export function MovementToggle({
  moving,
  onMoving,
}: {
  moving: boolean;
  onMoving: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center lg:block" id="situationBlock">
      <div className="cap shrink-0 px-5 text-patina lg:px-6 lg:pb-2">Situation</div>
      <div className="flex lg:block" role="radiogroup" aria-label="Situation">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={moving === v}
            data-testid={v && moving ? 'movement-flag' : undefined}
            onClick={() => onMoving(v)}
            className={entry + ' ' + (moving === v ? marked : unmarked)}
          >
            <span className={rule(moving === v)}>{v ? 'Moving' : 'Set'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* At lg+ the roster is a static column under the search field; below lg there
   is no column to stand in, so it becomes an absolute overlay. */
export function PlayerIndex({
  players,
  player,
  onPlayer,
}: {
  players: PlayerOption[];
  player: PlayerOption | null;
  onPlayer: (p: PlayerOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const chosen = useRef<HTMLLIElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return players;
    return players.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, query]);

  useEffect(() => setCursor(0), [query]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    const node = listRef.current?.children[cursor] as HTMLElement | undefined;
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [cursor]);

  /* 362 entries, so the selected one has to be scrolled back into view. */
  useEffect(() => {
    if (open) return;
    chosen.current?.scrollIntoView({ block: 'center', inline: 'center' });
  }, [player, open]);

  const pick = (p: PlayerOption) => {
    onPlayer(p);
    setQuery('');
    setOpen(false);
  };

  return (
    <div
      className="relative flex min-h-0 w-full flex-1 flex-col lg:static"
      ref={box}
      id="playerBlock"
    >
      <div className="shrink-0 px-5 py-2 lg:px-6 lg:pt-0">
        <div className="flex items-center gap-2 border-b border-patina py-2 focus-within:border-brass">
          <Search size={14} className="shrink-0 text-patina" />
          <input
            id="playerSearch"
            type="text"
            aria-label={'Search ' + players.length + ' charted players'}
            aria-controls="playerList"
            autoComplete="off"
            className="w-full bg-transparent text-[13px] text-cream outline-none placeholder:text-patina"
            placeholder={'Search ' + players.length + ' players'}
            value={open ? query : (player?.name ?? '')}
            onFocus={() => {
              setQuery('');
              setOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(c + 1, matches.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(c - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (matches[cursor]) pick(matches[cursor]);
              } else if (e.key === 'Escape') {
                setOpen(false);
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
          {player && !open && (
            <button
              type="button"
              aria-label={'Clear ' + player.name}
              onClick={() => onPlayer(null)}
              className="shrink-0 cursor-pointer text-patina hover:text-cream"
            >
              <Close size={13} />
            </button>
          )}
        </div>
      </div>

      <ul
        id="playerList"
        ref={listRef}
        role="listbox"
        aria-label="Charted players"
        className={
          'z-20 border border-seam bg-enamel ' +
          'absolute top-full right-5 left-5 max-h-[320px] overflow-y-auto ' +
          (open ? 'block ' : 'hidden ') +
          'lg:static lg:right-auto lg:left-auto lg:mt-3 lg:block lg:min-h-0 lg:max-h-none ' +
          'lg:flex-1 lg:overflow-y-auto lg:border-0'
        }
      >
        {matches.length === 0 && (
          <li className="px-4 py-2.5 text-[13px] text-patina lg:px-6">
            No player in the roster matches “{query}”.
          </li>
        )}
        {matches.map((p, i) => {
          const isOpen = player?.id === p.id;
          return (
            <li
              key={p.id}
              ref={isOpen ? chosen : undefined}
              role="option"
              aria-selected={isOpen}
              onMouseEnter={() => setCursor(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              className={
                'cursor-pointer px-4 py-2 text-[13px] lg:px-6 lg:py-2.5 lg:tracking-[0.08em] ' +
                /* The keyboard cursor gets weight only. A second fill here
                   would read as a second open entry. */
                (isOpen
                  ? 'bg-brass font-bold text-enamel'
                  : i === cursor
                    ? 'text-cream'
                    : 'text-patina')
              }
            >
              {p.name}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
