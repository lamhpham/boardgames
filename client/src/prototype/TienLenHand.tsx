// PROTOTYPE, throwaway. A copy of TienLen.tsx with a Hand that can be moved, and the Sort button.
import { useState } from 'react';
import { isFourPairChop, type Card, type TienLenView } from '@cards/engine';
import { Cards } from '../Card';
import { seatSpot, Table, type LiveRoom } from '../Table';
import { MovableHand, type Variant } from './MovableHand';
import { shuffle } from './Prototype';

interface Props {
  variant: Variant;
  room: LiveRoom;
  table: TienLenView;
  nameOf: (id: string) => string;
  problem: string;
  act: (action: unknown) => Promise<string | null>;
  again: () => void;
}

/** Mounted anew for every Round, so the cards start in random order again. */
export function TienLenHand({ variant, room, table, nameOf, problem, act, again }: Props) {
  const { trick } = table;
  const [order, setOrder] = useState<Card[]>(() => shuffle(table.hand));
  const [picked, setPicked] = useState<Card[]>([]);
  const hand = order.filter((card) => table.hand.includes(card));
  const selected = picked.filter((card) => hand.includes(card));
  const myTurn = table.turn === 'you';
  const canChop = trick !== null && isFourPairChop(selected, trick.cards);
  const me = table.seats.find((s) => s.id === 'you')!;

  let status = myTurn ? 'Your turn' : nameOf(table.turn ?? '') + '’s turn';
  if (!trick && table.playing) status = myTurn ? 'You lead. ' + (table.mustPlay === null ? 'Play any set.' : 'Include your lowest card.') : status;
  if (!table.playing) status = 'The round is over.';

  return (
    <Table
      room={room}
      table={table}
      nameOf={nameOf}
      status={problem || status}
      bar={<><button>Leave</button><button>Rules</button><button>🔊</button></>}
      seats={table.seats.map((s) => ({
        id: s.id, info: (table.points[s.id] ?? 0) + ' points', note: s.out ? 'Finished' : s.passed ? 'Passed' : '', cards: s.cards, active: s.id === table.turn, dim: s.out || s.passed,
      }))}
      middle={table.results ? (
        <ol className="places">{table.results.map((r) => <li key={r.id}>{r.id === 'you' ? 'You' : nameOf(r.id)} {r.delta > 0 ? '+' + r.delta : r.delta}</li>)}</ol>
      ) : trick && (
        <div key={trick.cards.join()} className="thrown" style={seatSpot(table.seats.map((s) => s.id), 'you', trick.by)}>
          <Cards cards={trick.cards} />
          <p>Played by {trick.by === 'you' ? 'you' : nameOf(trick.by)}</p>
        </div>
      )}
      hand={hand.length > 0 && (
        <MovableHand
          variant={variant}
          cards={hand}
          selected={selected}
          onToggle={(card) => setPicked(selected.includes(card) ? selected.filter((c) => c !== card) : [...selected, card])}
          onMove={setOrder}
        />
      )}
      moves={!table.playing ? <button className="primary" onClick={again}>New deal</button> : !me.out && (
        <>
          <button onClick={() => setOrder([...hand].sort((a, b) => a - b))}>Sort</button>
          <button disabled={!myTurn || !trick} onClick={() => void act({ type: 'pass' })}>Pass</button>
          <button className="primary" disabled={myTurn ? !selected.length : !canChop} onClick={() => void act({ type: 'play', cards: selected })}>Play</button>
        </>
      )}
    />
  );
}
