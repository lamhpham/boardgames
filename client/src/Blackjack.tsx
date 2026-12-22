import { useState } from 'react';
import type { BlackjackView } from '@cards/engine';
import { Cards } from './Card';
import { Seat, type TableProps } from './Room';

const OUTCOMES = { blackjack: 'Blackjack', win: 'Wins', push: 'Push', lose: 'Loses' };

export function Blackjack({ table, you, nameOf, act }: TableProps<BlackjackView>) {
  const [bet, setBet] = useState(10);
  const myTurn = table.turn === you;
  const amount = table.bets ? Math.min(table.bets.max, Math.max(table.bets.min, bet)) : 0;

  return (
    <>
      <p className="note">Round {table.round} of {table.maxRounds}</p>
      {table.final && (
        <h2 className="winner">{table.final.winner ? nameOf(table.final.winner) + ' wins the match' : 'The match is a draw'}</h2>
      )}
      <section className="centre" aria-live="polite">
        {table.dealer.length > 0 ? <Cards cards={table.dealer} /> : <p>Place your bets</p>}
        {table.dealer.length > 0 && <p>Dealer{table.dealerTotal !== null && ' has ' + table.dealerTotal}</p>}
      </section>
      <ul className="seats wide">
        {table.seats.map((s) => (
          <Seat key={s.id} name={s.id === you ? 'You' : nameOf(s.id)} turn={s.id === table.turn} dim={s.out}>
            <span>{s.out ? 'Eliminated' : s.chips + ' chips'}{s.bet > 0 && ', bet ' + s.bet}</span>
            {s.cards.length > 0 && <Cards cards={s.cards} />}
            {s.cards.length > 0 && (
              <span>
                {s.total}{s.total > 21 && ', bust'}
                {s.result && '. ' + OUTCOMES[s.result.outcome] + (s.result.net ? ' ' + Math.abs(s.result.net) : '')}
              </span>
            )}
          </Seat>
        ))}
      </ul>
      {table.bets && (
        <form
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            void act({ type: 'bet', amount });
          }}
        >
          <label>
            Your bet: <b>{amount}</b>
            <input type="range" min={table.bets.min} max={table.bets.max} value={amount} onChange={(e) => setBet(Number(e.target.value))} />
          </label>
          <button className="primary">Bet {amount}</button>
        </form>
      )}
      {myTurn && (
        <div className="actions">
          <button disabled={!table.canDouble} onClick={() => void act({ type: 'double' })}>Double</button>
          <button onClick={() => void act({ type: 'stand' })}>Stand</button>
          <button className="primary" onClick={() => void act({ type: 'hit' })}>Hit</button>
        </div>
      )}
    </>
  );
}
