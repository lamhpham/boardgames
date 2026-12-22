import { useState } from 'react';
import type { PokerView } from '@cards/engine';
import { Cards } from './Card';
import { Seat, type TableProps } from './Room';

export function Poker({ table, you, nameOf, act }: TableProps<PokerView>) {
  const [wanted, setWanted] = useState(0);
  const { options } = table;
  const raise = options?.raise;
  const to = raise ? Math.min(raise.max, Math.max(raise.min, wanted)) : 0;

  return (
    <>
      <p className="note">Round {table.round}, blinds {table.blinds.small}/{table.blinds.big}</p>
      {table.final && <h2 className="winner">{nameOf(table.final.winner)} wins the match</h2>}
      <section className="centre" aria-live="polite">
        {table.board.length > 0 && <Cards cards={table.board} />}
        <p>Pot {table.pot}</p>
        {table.results?.map((r) => <p key={r.id}><b>{nameOf(r.id)} wins {r.won}</b>{r.hand && ' with: ' + r.hand.toLowerCase()}</p>)}
      </section>
      <ul className="seats wide">
        {table.seats.map((s) => (
          <Seat key={s.id} name={s.id === you ? 'You' : nameOf(s.id)} turn={s.id === table.turn} dim={s.out || s.folded}>
            <span>
              {s.out ? 'Eliminated' : s.chips === 0 ? 'All in' : s.chips + ' chips'}
              {!s.out && s.folded && ', folded'}
              {s.bet > 0 && ', bet ' + s.bet}
            </span>
            {s.id === table.button && <span>Dealer button</span>}
            {!s.out && !s.folded && s.id !== you && <Cards cards={s.cards ?? [null, null]} />}
          </Seat>
        ))}
      </ul>
      {table.seats.some((s) => s.id === you && s.cards?.length) && (
        <section className="mine">
          <h2>{options ? 'Your turn' : 'Your hand'}</h2>
          <Cards cards={table.seats.find((s) => s.id === you)!.cards!} />
        </section>
      )}
      {options && (
        <div className="actions">
          <button onClick={() => void act({ type: 'fold' })}>Fold</button>
          <button className={raise ? '' : 'primary'} onClick={() => void act({ type: options.toCall ? 'call' : 'check' })}>
            {options.toCall ? 'Call ' + options.toCall : 'Check'}
          </button>
          {raise && (
            <>
              <label>
                Raise to: <b>{to}</b>
                <input type="range" min={raise.min} max={raise.max} value={to} onChange={(e) => setWanted(Number(e.target.value))} />
              </label>
              <button className="primary" onClick={() => void act({ type: 'raise', to })}>{to === raise.max ? 'All in' : 'Raise to ' + to}</button>
            </>
          )}
        </div>
      )}
    </>
  );
}
