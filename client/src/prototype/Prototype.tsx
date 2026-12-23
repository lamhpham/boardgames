// PROTOTYPE, throwaway. Never merge. Question: how should moving a card in your Tien Len Hand feel?
// Answer: C (two rows) on phones, A (one fan) on computers, and no moving with the keyboard. /prototype shows that.
// The three ways are still there with ?variant=A|B|C. The rules and the table are the real ones, the other Players are simple bots.
import { useEffect, useState } from 'react';
import { GAMES, rankOf, type Card, type Table as Rules, type TienLenView } from '@cards/engine';
import type { LiveRoom } from '../Table';
import { TienLenHand } from './TienLenHand';
import type { Variant } from './MovableHand';
import './proto.css';

const NAMES: Record<string, string> = { you: 'Sly Otter 42', b: 'Brave Tiger 7', c: 'Witty Crane 94', d: 'Gentle Fox 45' };
const IDS = Object.keys(NAMES);
const VARIANTS: Record<Variant | 'chosen', string> = { chosen: 'Chosen', A: 'Slide', B: 'Lift and gap', C: 'Two rows' };
const KEYS = Object.keys(VARIANTS) as (Variant | 'chosen')[];
const PHONE = matchMedia('(max-width: 44rem)');
const SECONDS = 30;

export function shuffle(cards: Card[]) {
  const mixed = [...cards];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

/** Leads its lowest rank, beats singles, pairs and triples with the lowest that fits, and passes on anything else. */
function botMove(rules: Rules<TienLenView>, id: string) {
  const { hand, trick } = rules.view(id);
  const groups = [...new Set(hand.map(rankOf))].map((rank) => hand.filter((c) => rankOf(c) === rank));
  if (!trick) return rules.act(id, { type: 'play', cards: groups[0].length === 4 ? groups[0].slice(0, 1) : groups[0] });
  const size = trick.cards.length;
  for (const cards of groups.filter((g) => g.length >= size).map((g) => g.slice(-size))) {
    try {
      return rules.act(id, { type: 'play', cards });
    } catch { /* Too low, or another kind of set. */ }
  }
  rules.timeout();
}

function deal(rules: Rules<TienLenView>) {
  // An instant win would leave no Hand to try, so another table looks at the deck first.
  const probe = GAMES.tienlen.create(() => 0);
  let deck: Card[];
  do {
    deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
    probe.start(IDS, deck, { maxPlayers: 4, responseSeconds: SECONDS });
  } while (!probe.playing);
  rules.start(IDS, deck, { maxPlayers: 4, responseSeconds: SECONDS });
}

export function Prototype() {
  const [variant, setVariant] = useState(() => KEYS.find((k) => k === new URLSearchParams(location.search).get('variant')) ?? 'chosen');
  const [phone, setPhone] = useState(PHONE.matches);
  const [rules] = useState(() => {
    const created = GAMES.tienlen.create(() => 0) as Rules<TienLenView>;
    deal(created);
    return created;
  });
  const [live, setLive] = useState(() => ({ table: rules.view('you'), step: rules.step, deadline: Date.now() + SECONDS * 1000 }));
  const [problem, setProblem] = useState('');
  const refresh = () => setLive({ table: rules.view('you'), step: rules.step, deadline: Date.now() + SECONDS * 1000 });
  const { table, step } = live;

  useEffect(() => {
    const change = () => setPhone(PHONE.matches);
    PHONE.addEventListener('change', change);
    return () => PHONE.removeEventListener('change', change);
  }, []);
  useEffect(() => history.replaceState(null, '', '?variant=' + variant), [variant]);
  useEffect(() => {
    if (!table.playing || !table.turn) return;
    const { turn } = table;
    const timer = setTimeout(() => {
      if (turn === 'you') rules.timeout();
      else botMove(rules, turn);
      refresh();
    }, turn === 'you' ? SECONDS * 1000 : 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const room: LiveRoom = {
    code: 'PROTO1', game: 'tienlen', you: 'you', hostId: 'you', settings: { maxPlayers: 4, responseSeconds: SECONDS },
    players: IDS.map((id) => ({ id, name: NAMES[id], connected: true, ready: true })),
    openRequests: [], myRequest: null, startBlocked: null, msLeft: null, table, deadline: table.playing ? live.deadline : null, receivedAt: 0, connection: 'proto',
  };
  const act = async (action: unknown) => {
    try {
      rules.act('you', action);
      setProblem('');
      refresh();
      return null;
    } catch (error) {
      setProblem((error as Error).message);
      return (error as Error).message;
    }
  };
  const again = () => {
    deal(rules);
    setProblem('');
    refresh();
  };
  const turn = (by: number) => setVariant(KEYS[(KEYS.indexOf(variant) + by + KEYS.length) % KEYS.length]);

  return (
    <div className="proto">
      <main className="room" aria-label="Tien Len">
        <TienLenHand key={table.round} variant={variant === 'chosen' ? (phone ? 'C' : 'A') : variant} room={room} table={table} nameOf={(id) => NAMES[id]} problem={problem} act={act} again={again} />
      </main>
      <nav className="switcher" aria-label="Prototype controls">
        <button aria-label="Previous way" onClick={() => turn(-1)}>←</button>
        <b>{variant === 'chosen' ? '' : variant + ': '}{VARIANTS[variant]}</b>
        <button aria-label="Next way" onClick={() => turn(1)}>→</button>
        <button onClick={again}>New deal</button>
      </nav>
    </div>
  );
}
