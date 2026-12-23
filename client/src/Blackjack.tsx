import { useState } from 'react';
import type { BlackjackView } from '@cards/engine';
import { Cards, Fan } from './Card';
import { amountSlider } from './Chips';
import type { MatchProps } from './Room';
import { Table } from './Table';

type BlackjackSeat = BlackjackView['seats'][number];

const OUTCOMES = { blackjack: 'blackjack wins', win: 'wins', push: 'push', lose: 'loses' };

export function noteOf({ cards, total, result }: BlackjackSeat) {
  if (cards.length === 0) return '';
  if (result) return total + ', ' + OUTCOMES[result.outcome] + (result.net ? ' ' + Math.abs(result.net) : '');
  return total > 21 ? total + ', bust' : 'Total ' + total;
}

export function Blackjack({ room, table, nameOf, turnText, act, bar, nextRound }: MatchProps<BlackjackView>) {
  // Kept here, so that the next round starts from the same bet.
  const [wanted, setWanted] = useState(0);
  const { playing, phase, dealer, dealerTotal } = table;
  const me = table.seats.find((s) => s.id === room.you);
  // Late arrivals can take the places of players who left, so those go once their cards do. The oval fits six.
  const seats = table.seats.filter((s) => s.cards.length > 0 || room.players.some((p) => p.id === s.id));
  let status = '';
  if (phase === 'betting') status = table.bets ? 'Place your bet' : 'Waiting for bets';
  if (phase === 'acting') status = turnText;

  return (
    <Table
      room={room}
      table={table}
      nameOf={nameOf}
      bar={bar}
      status={status}
      seats={seats.map((s) => ({
        id: s.id,
        info: s.out ? 'Eliminated' : s.chips + ' chips',
        note: noteOf(s),
        cards: 0,
        open: s.cards,
        chips: s.chips,
        bet: s.bet,
        // Everyone bets at the same time.
        active: s.id === table.turn || (phase === 'betting' && !s.out && s.bet === 0),
        dim: s.out,
      }))}
      middle={
        <>
          <small>Round {table.round}</small>
          <p>Dealer{dealerTotal !== null && ': ' + dealerTotal + (dealerTotal > 21 ? ', bust' : '')}</p>
          {dealer.length > 0 && <Cards cards={dealer} />}
        </>
      }
      hand={me && me.cards.length > 0 && <Fan cards={me.cards} />}
      moves={playing ? me && !me.out && <Moves table={table} me={me} wanted={wanted} setWanted={setWanted} act={act} /> : nextRound}
    />
  );
}

interface MovesProps {
  table: BlackjackView;
  me: BlackjackSeat;
  wanted: number;
  setWanted: (amount: number) => void;
  act: MatchProps<BlackjackView>['act'];
}

/** Shown disabled between turns, so that the table keeps its size. */
function Moves({ table, me, wanted, setWanted, act }: MovesProps) {
  if (table.phase === 'betting') {
    const { min, max } = table.bets ?? { min: me.bet, max: me.bet };
    const { amount, slider } = amountSlider({ min, max }, min, wanted);
    return (
      <>
        <input {...slider} aria-label="Your bet" disabled={!table.bets} onChange={(e) => setWanted(Number(e.target.value))} />
        <button className="primary" disabled={!table.bets} onClick={() => void act({ type: 'bet', amount })}>Bet {amount}</button>
      </>
    );
  }
  const myTurn = table.turn === me.id;
  return (
    <>
      <button disabled={!table.canDouble} onClick={() => void act({ type: 'double' })}>Double</button>
      <button disabled={!myTurn} onClick={() => void act({ type: 'stand' })}>Stand</button>
      <button className="primary" disabled={!myTurn} onClick={() => void act({ type: 'hit' })}>Hit</button>
    </>
  );
}
