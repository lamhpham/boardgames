import { useEffect, useState } from 'react';
import type { PokerView } from '@cards/engine';
import { Card, Fan } from './Card';
import { amountSlider, Chips } from './Chips';
import type { MatchProps } from './Room';
import { Table } from './Table';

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

export function Poker({ room, table, nameOf, turnText, act, bar, nextRound }: MatchProps<PokerView>) {
  const { you } = room;
  const { playing, board, blinds, results } = table;
  const me = table.seats.find((s) => s.id === you);
  const canAct = playing && me && !me.folded && me.chips > 0;

  return (
    <Table
      room={room}
      table={table}
      nameOf={nameOf}
      bar={bar}
      status={playing ? turnText : ''}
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
      moves={playing ? canAct && <Moves table={table} act={act} /> : nextRound}
    />
  );
}

/** Shown disabled between turns, so that the table keeps its size. */
function Moves({ table, act }: { table: PokerView; act: MatchProps<PokerView>['act'] }) {
  const { options, blinds } = table;
  const [wanted, setWanted] = useState(0);
  const { toCall, raise } = options ?? { toCall: 0, raise: null };
  const { amount: to, slider } = amountSlider(raise ?? { min: 0, max: 0 }, blinds.big, wanted);
  // Every turn starts from the minimum, also when the clock ended the last one.
  useEffect(() => setWanted(0), [table.turn, table.board.length]);

  return (
    <>
      <input {...slider} aria-label="Raise to" disabled={!raise} onChange={(e) => setWanted(Number(e.target.value))} />
      <button disabled={!options} onClick={() => void act({ type: 'fold' })}>Fold</button>
      <button className={raise ? '' : 'primary'} disabled={!options} onClick={() => void act({ type: toCall ? 'call' : 'check' })}>
        {toCall ? 'Call ' + toCall : 'Check'}
      </button>
      <button className="primary" disabled={!raise} onClick={() => void act({ type: 'raise', to })}>
        {!raise ? 'Raise' : to === raise.max ? 'All in ' + to : 'Raise to ' + to}
      </button>
    </>
  );
}
