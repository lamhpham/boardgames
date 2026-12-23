// PROTOTYPE, throwaway. Three layouts for Tic-tac-toe and Battleship on /prototype,
// switched with ?variant=A|B|C and ?game=ttt|ships. Never merge.
import { useEffect, useState } from 'react';
import { Shell } from '../Shell';
import { NAMES, useGame, type GameName } from './useGame';
import { VariantA } from './VariantA';
import { VariantB } from './VariantB';
import { VariantC } from './VariantC';
import './proto.css';

const VARIANTS = { A: ['Felt table', VariantA], B: ['School notebook', VariantB], C: ['Night watch', VariantC] } as const;
type Key = keyof typeof VARIANTS;
const query = new URLSearchParams(location.search);

export function Prototype() {
  const [variant, setVariant] = useState<Key>(() => (query.get('variant') ?? 'A') in VARIANTS ? ((query.get('variant') ?? 'A') as Key) : 'A');
  const g = useGame(query.get('game') === 'ships' ? 'ships' : 'ttt');
  const [name, View] = VARIANTS[variant];
  const go = (by: number) => setVariant((v) => { const keys = Object.keys(VARIANTS) as Key[]; return keys[(keys.indexOf(v) + by + 3) % 3]; });

  useEffect(() => history.replaceState(null, '', `?game=${g.game}&variant=${variant}`), [g.game, variant]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('input, select, textarea, .ship')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="proto">
      <Shell name={NAMES.you}><main className={'room v' + variant}><View g={g} /></main></Shell>
      <nav className="switcher" aria-label="Prototype controls">
        <button onClick={() => go(-1)} aria-label="Previous look">←</button><b>{variant}<span>: {name}</span></b><button onClick={() => go(1)} aria-label="Next look">→</button>
        <select aria-label="Game" value={g.game} onChange={(e) => g.pick(e.target.value as GameName)}><option value="ttt">Tic-tac-toe</option><option value="ships">Battleship</option></select>
        <select aria-label="Jump to" value="" onChange={(e) => (e.target.value === 'setup' ? g.leave() : e.target.value === 'new' ? g.start() : g.almost(e.target.value as 'you' | 'bot'))}>
          <option value="" disabled>Jump to</option><option value="setup">Settings</option><option value="new">New round</option><option value="you">You are about to win</option><option value="bot">You are about to lose</option>
        </select>
      </nav>
    </div>
  );
}
