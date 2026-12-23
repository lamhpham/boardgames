import { useState } from 'react';
import { isFourPairChop, type TienLenView } from '@cards/engine';
import { Cards } from './Card';
import { useHandOrder } from './handOrder';
import { MovableHand } from './MovableHand';
import type { TableProps } from './Room';
import { seatSpot, Table } from './Table';

function noteOf({ left, out, passed, cards }: TienLenView['seats'][number]) {
  if (left) return 'Left';
  if (out) return cards ? 'Out' : 'Finished';
  return passed ? 'Passed' : '';
}

export function TienLen({ room, table, nameOf, turnText, act, bar }: TableProps<TienLenView>) {
  const [picked, setPicked] = useState<number[]>([]);
  const { you } = room;
  const { trick } = table;
  const [hand, arrange] = useHandOrder(room.code, table.round, table.hand);
  const selected = picked.filter((card) => hand.includes(card));
  const myTurn = table.turn === you;
  const chopOnly = myTurn && table.chopOnly;
  const inRound = table.seats.some((s) => s.id === you && !s.out);
  const canChop = trick !== null && isFourPairChop(selected, trick.cards);
  // Four pairs in a row may chop out of turn.
  const outOfTurnChop = !myTurn && canChop && trick.by !== you;
  const toggle = (card: number) => setPicked(selected.includes(card) ? selected.filter((c) => c !== card) : [...selected, card]);

  let status = turnText;
  if (!trick) status = myTurn ? 'You lead. ' + (table.mustPlay === null ? 'Play any set.' : 'Include your lowest card.') : nameOf(table.turn ?? '') + ' leads';
  if (chopOnly) status = 'Chop with four pairs in a row, or pass.';

  return (
    <Table
      room={room}
      table={table}
      nameOf={nameOf}
      bar={bar}
      status={status}
      seats={table.seats.map((s) => ({
        id: s.id,
        info: s.id in table.points ? table.points[s.id] + ' points' : '',
        note: noteOf(s),
        cards: s.cards,
        active: s.id === table.turn,
        dim: s.out || s.passed,
      }))}
      middle={trick && (
        <div key={trick.cards.join()} className="thrown" style={seatSpot(table.seats.map((s) => s.id), you, trick.by)}>
          <Cards cards={trick.cards} />
          <p>Played by {trick.by === you ? 'you' : nameOf(trick.by)}</p>
        </div>
      )}
      hand={hand.length > 0 && <MovableHand key={table.round} cards={hand} selected={selected} onToggle={toggle} onMove={arrange} />}
      moves={inRound && (
        <>
          <button onClick={() => arrange([...hand].sort((a, b) => a - b))}>Sort</button>
          <button disabled={!myTurn || !trick} onClick={() => void act({ type: 'pass' })}>Pass</button>
          <button
            className="primary"
            disabled={myTurn && !chopOnly ? selected.length === 0 : !canChop || (!myTurn && !outOfTurnChop)}
            onClick={() => void act({ type: 'play', cards: selected })}
          >
            {chopOnly || outOfTurnChop ? 'Chop' : 'Play'}
          </button>
        </>
      )}
    />
  );
}
