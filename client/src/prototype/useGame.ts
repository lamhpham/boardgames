// PROTOTYPE, throwaway. All state is in memory. "bot" stands in for the friend on the other phone.
import { useEffect, useState } from 'react';
import { badShips, botMark, botShot, clamp, G, isSunk, N, place, randomFleet, shipCells, winLine, type Cells, type Mark, type Ship } from './rules';

export type GameName = 'ttt' | 'ships';
export type Side = 'you' | 'bot';
export interface Settings { first: 'random' | 'host' | 'guest'; seconds: number | null; hitAgain: boolean }

export const NAMES: Record<Side, string> = { you: 'Sly Otter 42', bot: 'Brave Tiger 7' };

interface State {
  game: GameName;
  settings: Settings;
  phase: 'setup' | 'placing' | 'play' | 'over';
  turn: Side;
  mark: Mark;
  cells: Cells;
  line: number[];
  fleet: Ship[];
  foe: Ship[];
  /** Your shots at the other fleet, and theirs at yours. */
  shots: Record<Side, number[]>;
  last: number | null;
  deadline: number | null;
  total: number;
  result: { winner: Side | null; why: string } | null;
  points: Record<Side, number>;
  round: number;
  log: { by: Side; text: string }[];
  aim: number | null;
}

const fresh = (game: GameName): State => ({
  game, settings: { first: 'random', seconds: 30, hitAgain: true }, phase: 'setup', turn: 'you', mark: 'X', cells: Array<null>(N * N).fill(null), line: [],
  fleet: randomFleet(), foe: randomFleet(), shots: { you: [], bot: [] }, last: null, deadline: null, total: 30, result: null, points: { you: 0, bot: 0 }, round: 0, log: [], aim: null,
});
const other = (side: Side): Side => (side === 'you' ? 'bot' : 'you');
const clock = (s: State): State => ({ ...s, aim: null, total: s.settings.seconds ?? 0, deadline: s.settings.seconds ? Date.now() + s.settings.seconds * 1000 : null });

function finish(s: State, winner: Side | null, why: string): State {
  return {
    ...s, phase: 'over', aim: null, result: { winner, why }, total: 15, deadline: Date.now() + 15_000,
    points: winner ? { ...s.points, [winner]: s.points[winner] + 1 } : s.points,
  };
}

function start(s: State): State {
  const first: Side = s.settings.first === 'random' ? (Math.random() < 0.5 ? 'you' : 'bot') : s.settings.first === 'host' ? 'you' : 'bot';
  const next: State = { ...fresh(s.game), settings: s.settings, points: s.points, round: s.round + 1, turn: first, mark: first === 'you' ? 'X' : 'O' };
  return s.game === 'ttt' ? clock({ ...next, phase: 'play' }) : { ...next, phase: 'placing', total: 60, deadline: Date.now() + 60_000 };
}

function move(s: State, by: Side, at: number): State {
  if (s.phase !== 'play' || s.turn !== by) return s;
  if (s.game === 'ttt') {
    if (s.cells[at]) return s;
    const cells = [...s.cells];
    cells[at] = by === 'you' ? s.mark : s.mark === 'X' ? 'O' : 'X';
    const next = { ...s, cells, last: at, log: [{ by, text: place(at, N) }, ...s.log] };
    const line = winLine(cells, at);
    if (line) return finish({ ...next, line }, by, line.length + ' in a row');
    if (cells.every(Boolean)) return finish(next, null, 'The board is full');
    return clock({ ...next, turn: other(by) });
  }
  if (s.shots[by].includes(at)) return s;
  const target = by === 'you' ? s.foe : s.fleet;
  const shots = { ...s.shots, [by]: [...s.shots[by], at] };
  const ship = target.find((x) => shipCells(x).includes(at));
  const sunk = ship && isSunk(ship, shots[by]);
  const next = { ...s, shots, last: at, log: [{ by, text: place(at, G) + (sunk ? ' sinks the ' + ship.name.toLowerCase() : ship ? ' hits' : ' misses') }, ...s.log] };
  if (target.every((x) => isSunk(x, shots[by]))) return finish(next, by, 'The whole fleet is sunk');
  return clock({ ...next, turn: ship && s.settings.hitAgain ? by : other(by) });
}

function timeUp(s: State): State {
  if (s.phase === 'over') return start(s);
  if (s.phase === 'placing') return clock({ ...s, phase: 'play', fleet: badShips(s.fleet).length ? randomFleet() : s.fleet });
  if (s.game === 'ttt') return finish(s, other(s.turn), 'Time ran out');
  const free = Array.from({ length: G * G }, (_, i) => i).filter((x) => !s.shots[s.turn].includes(x));
  return move(s, s.turn, free[Math.floor(Math.random() * free.length)]);
}

/** Jumps close to the end, to look at the result screens. */
function almost(s: State, winner: Side): State {
  const next = clock({ ...start(s), phase: 'play', turn: winner });
  if (s.game === 'ttt') {
    const mine = winner === 'you' ? next.mark : next.mark === 'X' ? 'O' : 'X';
    const cells = [...next.cells];
    [96, 97, 98, 99, 66, 82].forEach((x) => (cells[x] = mine));
    [111, 112, 113, 126, 142, 81].forEach((x) => (cells[x] = mine === 'X' ? 'O' : 'X'));
    return { ...next, cells };
  }
  const target = winner === 'you' ? next.foe : next.fleet;
  const back = winner === 'you' ? next.fleet : next.foe;
  const misses = [3, 17, 25, 38, 44, 59, 61, 76, 83, 98].filter((x) => !target.some((t) => shipCells(t).includes(x)));
  return {
    ...next,
    shots: {
      [winner]: [...misses, ...target.flatMap(shipCells).slice(0, -1)],
      [other(winner)]: [...misses.filter((x) => !back.some((t) => shipCells(t).includes(x))), ...shipCells(back[4]), shipCells(back[1])[1]],
    } as State['shots'],
  };
}

export function useGame(initial: GameName) {
  const [s, setS] = useState(() => fresh(initial));

  useEffect(() => {
    if (s.deadline === null) return;
    const timer = setTimeout(() => setS(timeUp), s.deadline - Date.now());
    return () => clearTimeout(timer);
  }, [s.deadline]);

  useEffect(() => {
    if (s.phase !== 'play' || s.turn !== 'bot') return;
    const timer = setTimeout(
      () => setS((now) => move(now, 'bot', now.game === 'ttt' ? botMark(now.cells, now.mark === 'X' ? 'O' : 'X') : botShot(now.fleet, now.shots.bot))),
      1700,
    );
    return () => clearTimeout(timer);
  }, [s.phase, s.turn, s.log.length]);

  return {
    ...s,
    myTurn: s.phase === 'play' && s.turn === 'you',
    bad: badShips(s.fleet),
    pick: (game: GameName) => setS(fresh(game)),
    set: (settings: Partial<Settings>) => setS((now) => ({ ...now, settings: { ...now.settings, ...settings } })),
    start: () => setS(start),
    leave: () => setS((now) => fresh(now.game)),
    /** A mouse places a mark at once. A finger, and every Battleship shot, needs a second tap. */
    tap: (at: number, finger: boolean) => setS((now) => {
      if (now.phase !== 'play' || now.turn !== 'you') return now;
      if (now.game === 'ttt' ? now.cells[at] : now.shots.you.includes(at)) return now;
      return now.aim === at || (now.game === 'ttt' && !finger) ? move(now, 'you', at) : { ...now, aim: at };
    }),
    confirm: () => setS((now) => (now.aim === null ? now : move(now, 'you', now.aim))),
    giveUp: () => setS((now) => finish(now, 'bot', 'You gave up')),
    moveShip: (id: string, change: Partial<Ship>) => setS((now) => ({ ...now, fleet: now.fleet.map((x) => (x.id === id ? clamp({ ...x, ...change }) : x)) })),
    shuffle: () => setS((now) => ({ ...now, fleet: randomFleet() })),
    ready: () => setS((now) => (badShips(now.fleet).length ? now : clock({ ...now, phase: 'play' }))),
    almost: (winner: Side) => setS((now) => almost(now, winner)),
  };
}
export type Game = ReturnType<typeof useGame>;
