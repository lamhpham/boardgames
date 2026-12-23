import type { ReactNode } from 'react';
import type { BattleshipView } from '@cards/engine';
import { Avatar } from './Avatar';
import { SHIP_REASONS } from './Battleship';
import { resultText } from './DuelResult';

interface Props {
  table: BattleshipView;
  you: string;
  nameOf: (id: string) => string;
  goesFirst: ReactNode;
  /** The countdown to the next round, or what it waits for. */
  next: ReactNode;
  onClose: () => void;
}

/** Lies on top of both seas when a round has ended. The bar offers the same choices once it is closed. */
export function ResultPanel({ table, you, nameOf, goesFirst, next, onClose }: Props) {
  const { title, why } = resultText({ table, you, nameOf, reasons: SHIP_REASONS });
  // Someone who left has no points any more.
  const scores = Object.entries(table.points).filter(([id]) => table.seats.some((s) => s.id === id)).sort(([id]) => (id === you ? -1 : 1));
  return (
    <section className={'room-panel result-panel ' + (table.result!.winner === you ? 'victory' : 'defeat')} aria-label="Result">
      <header><h1>{title}<small>{why}</small></h1></header>
      <ul>{scores.map(([id, points]) => <li key={id}><Avatar name={nameOf(id)} /><b className="who">{id === you ? 'You' : nameOf(id)}</b>{points}</li>)}</ul>
      <div className="settings">{goesFirst}</div>
      <footer><button onClick={onClose}>See the board</button>{next}</footer>
    </section>
  );
}
