import { useState } from 'react';
import { isFourPairChop, type TienLenView } from '@cards/engine';
import { Card, Cards } from './Card';
import { Seat, type TableProps } from './Room';

const signed = (n: number) => (n > 0 ? '+' + n : String(n));

export function TienLen({ table, you, nameOf, act }: TableProps<TienLenView>) {
  const [picked, setPicked] = useState<number[]>([]);
  const selected = picked.filter((card) => table.hand.includes(card));
  const myTurn = table.turn === you;
  const chopOnly = myTurn && table.chopOnly;
  // Four pairs in a row may chop out of turn.
  const outOfTurnChop = !myTurn && selected.length === 8;
  const toggle = (card: number) => setPicked(selected.includes(card) ? selected.filter((c) => c !== card) : [...selected, card]);

  if (table.results) {
    return (
      <section className="results">
        <h2>{nameOf(table.results[0].id)} wins round {table.round}</h2>
        <table>
          <thead><tr><th>Place</th><th>Player</th><th>Round</th><th>Points</th></tr></thead>
          <tbody>
            {table.results.map((r) => (
              <tr key={r.id}>
                <td>{r.place}</td>
                <td>{nameOf(r.id)}{r.note && <small>{r.note}</small>}</td>
                <td>{signed(r.delta)}</td>
                <td>{table.points[r.id] ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  return (
    <>
      <ul className="seats">
        {table.seats.map((s) => (
          <Seat key={s.id} name={s.id === you ? 'You' : nameOf(s.id)} turn={s.id === table.turn} dim={s.out || s.passed}>
            <span>{s.out ? 'Out' : s.cards + (s.cards === 1 ? ' card' : ' cards')}{!s.out && s.passed && ', passed'}</span>
            <span>{table.points[s.id] ?? 0} points</span>
          </Seat>
        ))}
      </ul>
      <section className="centre" aria-live="polite">
        {table.trick ? (
          <>
            <Cards cards={table.trick.cards} />
            <p>Played by {table.trick.by === you ? 'you' : nameOf(table.trick.by)}</p>
            {chopOnly && <p>You may chop with four pairs in a row, or pass.</p>}
          </>
        ) : (
          <p>{myTurn ? 'Lead with any set' : nameOf(table.turn ?? '') + ' leads'}{table.mustPlay !== null && ' that includes your lowest card'}</p>
        )}
      </section>
      {table.hand.length > 0 && (
        <section className="mine">
          <h2>{myTurn ? 'Your turn' : 'Your hand'}</h2>
          <div className="hand">
            {table.hand.map((card) => <Card key={card} card={card} selected={selected.includes(card)} onClick={() => toggle(card)} />)}
          </div>
          <div className="actions">
            <button disabled={!myTurn || !table.trick} onClick={() => void act({ type: 'pass' })}>Pass</button>
            <button
              className="primary"
              disabled={chopOnly ? !isFourPairChop(selected, table.trick!.cards) : selected.length === 0 || (!myTurn && !outOfTurnChop)}
              onClick={() => void act({ type: 'play', cards: selected })}
            >
              {chopOnly || outOfTurnChop ? 'Chop' : 'Play'}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
