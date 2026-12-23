import { useState, type ReactNode } from 'react';
import type { PokerView } from '@cards/engine';
import { Card, Fan } from './Card';
import { Chips } from './Chips';
import type { TableProps } from './Room';
import { Table, type LiveRoom } from './Table';

type PokerSeat = PokerView['seats'][number];

function noteOf({ out, folded, chips }: PokerSeat, playing: boolean) {
  if (out) return 'Eliminated';
  if (folded) return 'Folded';
  return playing && chips === 0 ? 'All in' : '';
}

/** The cards at another player's seat, face down while they are hidden. */
function openCards({ out, folded, cards }: PokerSeat) {
  if (folded || (out && !cards)) return [];
  return cards ?? [null, null];
}

interface Props extends TableProps<PokerView> {
  room: LiveRoom;
  bar: ReactNode;
  /** Stands in for the moves between rounds. */
  nextRound: ReactNode;
}

export function Poker({ room, table, you, nameOf, act, bar, nextRound }: Props) {
  const { playing, board, blinds, results } = table;
  const me = table.seats.find((s) => s.id === you);
  const canAct = playing && me && !me.folded && me.chips > 0;

  return (
    <Table
      room={room}
      table={table}
      nameOf={nameOf}
      bar={bar}
      status={!playing ? '' : table.turn === you ? 'Your turn' : nameOf(table.turn ?? '') + '’s turn'}
      seats={table.seats.map((s) => ({
        id: s.id,
        info: s.out ? '' : s.chips + ' chips',
        note: noteOf(s, playing),
        cards: 0,
        open: openCards(s),
        chips: s.chips,
        bet: playing ? s.bet : 0,
        dealer: s.id === table.button,
        active: s.id === table.turn,
        dim: s.out || s.folded,
      }))}
      middle={
        <>
          <small>Round {table.round}, blinds {blinds.small}/{blinds.big}</small>
          {results
            ? results.map((r) => (
                <p key={r.id} className="won">{r.id === you ? 'You win' : nameOf(r.id) + ' wins'} {r.won}{r.hand && ' with: ' + r.hand.toLowerCase()}</p>
              ))
            : <p className="pot"><Chips amount={table.pot} /> Pot {table.pot}</p>}
          <div className="board">
            {Array.from({ length: 5 }, (_, i) => (i < board.length ? <Card key={i} card={board[i]} /> : <span key={i} className="card slot" />))}
          </div>
        </>
      }
      hand={me?.cards && me.cards.length > 0 && <Fan cards={me.cards} />}
      moves={playing ? canAct && <Moves options={table.options} act={act} /> : nextRound}
    />
  );
}

/** Shown disabled between turns, so that the table keeps its size. */
function Moves({ options, act }: { options: PokerView['options']; act: TableProps<PokerView>['act'] }) {
  const [wanted, setWanted] = useState(0);
  const { toCall, raise } = options ?? { toCall: 0, raise: null };
  const to = raise ? Math.min(raise.max, Math.max(raise.min, wanted)) : 0;
  const move = (action: unknown) => {
    setWanted(0);
    void act(action);
  };

  return (
    <>
      <input type="range" aria-label="Raise to" disabled={!raise} min={raise?.min ?? 0} max={raise?.max ?? 0} value={to} onChange={(e) => setWanted(Number(e.target.value))} />
      <button disabled={!options} onClick={() => move({ type: 'fold' })}>Fold</button>
      <button className={raise ? '' : 'primary'} disabled={!options} onClick={() => move({ type: toCall ? 'call' : 'check' })}>
        {toCall ? 'Call ' + toCall : 'Check'}
      </button>
      <button className="primary" disabled={!raise} onClick={() => move({ type: 'raise', to })}>
        {!raise ? 'Raise' : to === raise.max ? 'All in ' + to : 'Raise to ' + to}
      </button>
    </>
  );
}
