import { useEffect, useState } from 'react';
import { isSunk, type BattleshipView, type RoomView, type Shot } from '@cards/engine';
import { reducedMotion } from './Sea';
import type { LiveRoom } from './Table';

/** As long as the slowest effect of a Shot in style.css: the banner. */
const SHOW_MS = 2100;

/** The Shots of this Round whose effects still have to play. Those in the first view of a connection were fired before it. */
function useFreshShots(connection: string | undefined, round: number, shots: Shot[]): Shot[] {
  /** How many Shots of this Round need no more effects. */
  const [shown, setShown] = useState({ connection, round, shots: shots.length });
  if (shown.connection !== connection) setShown({ connection, round, shots: shots.length });
  else if (shown.round !== round) setShown({ ...shown, round, shots: 0 });
  useEffect(() => {
    if (shots.length <= shown.shots) return;
    const timer = setTimeout(() => setShown((s) => ({ ...s, shots: shots.length })), reducedMotion() ? 0 : SHOW_MS);
    return () => clearTimeout(timer);
  }, [round, shots.length, shown.shots]);
  return shots.slice(shown.shots);
}

/** The Round as it was before the result: no Point for it yet, and the ships of the other Fleet that are not sunk stay hidden. */
function undecided(table: BattleshipView, you: string): BattleshipView {
  const winner = table.result!.winner!;
  const myShots = table.shots.filter((shot) => shot.by === you);
  return {
    ...table,
    playing: true,
    result: null,
    points: { ...table.points, [winner]: table.points[winner] - 1 },
    fleets: Object.fromEntries(Object.entries(table.fleets).map(([id, fleet]) => [id, id === you ? fleet : fleet.filter((ship) => isSunk(ship, myShots))])),
  };
}

/** The fresh Shots of Battleship, and the table to show. The result waits for the last explosion, and so does everything that would give it away. */
export function useShotEffects({ connection, table, you }: LiveRoom): { table: RoomView['table']; fresh: Shot[] } {
  const battle = table?.game === 'battleship' ? table : null;
  const fresh = useFreshShots(connection, battle?.round ?? 0, battle?.shots ?? []);
  return { table: battle?.result && fresh.length ? undecided(battle, you) : table, fresh };
}
