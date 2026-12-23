// PROTOTYPE, throwaway. A: the board lies on the felt table that the card games use.
import { useState } from 'react';
import { Avatar } from '../Avatar';
import { Bar2, Clock, MarkShape, resultOf, Sea, seas, SettingsPanel, statusOf, TttBoard } from './parts';
import { NAMES, type Game, type Side } from './useGame';

function Plate({ g, side }: { g: Game; side: Side }) {
  const active = g.phase === 'placing' ? side === 'you' : g.phase === 'play' && g.turn === side;
  const mark = side === 'you' ? g.mark : g.mark === 'X' ? 'O' : 'X';
  return (
    <div className={'seat pa-seat' + (active ? ' active' : '')}>
      <div className="plate">
        <Avatar name={NAMES[side]} />
        <span className="who"><b>{side === 'you' ? 'You' : NAMES[side]}</b><small>{g.points[side]} {g.points[side] === 1 ? 'point' : 'points'}</small></span>
        {g.game === 'ttt' && <span className="pa-mark"><MarkShape mark={mark} /></span>}
        {active && <Clock g={g} />}
      </div>
    </div>
  );
}

export function VariantA({ g }: { g: Game }) {
  const [seen, setSeen] = useState(0);
  if (g.phase === 'setup') return <><div className="felt"><SettingsPanel g={g} /></div><footer className="dock"><Bar2 g={g} /></footer></>;
  const { theirs, mine } = seas(g);
  const over = g.phase === 'over' && seen !== g.round;
  return (
    <>
      <div className={'felt pa ' + g.game + '-game ' + g.phase}>
        <div className="pa-side"><Plate g={g} side="bot" />{g.game === 'ships' && g.phase !== 'placing' && <div className="fit"><Sea {...theirs} /></div>}</div>
        {g.game === 'ttt' && <div className="fit"><TttBoard g={g} /></div>}
        <div className="pa-side own">{g.game === 'ships' && <div className="fit"><Sea {...mine} g={g.phase === 'placing' ? g : undefined} /></div>}<Plate g={g} side="you" /></div>
        <p className="status" aria-live="polite">{statusOf(g)}</p>
        {over && (
          <section className="room-panel pa-result">
            <header><h1>{resultOf(g).title}<small>{g.result!.why}</small></h1><Clock g={g} /></header>
            <ul>{(['you', 'bot'] as const).map((side) => <li key={side}><Avatar name={NAMES[side]} /><b className="who">{side === 'you' ? 'You' : NAMES[side]}</b>{g.points[side]}</li>)}</ul>
            <footer><button onClick={() => setSeen(g.round)}>See the board</button><button className="primary" onClick={g.start}>Next round</button></footer>
          </section>
        )}
      </div>
      <footer className="dock">
        <Bar2 g={g} />
        <div className="moves">
          {g.phase === 'placing' && <><button onClick={g.shuffle}>Random</button><button className="primary" disabled={g.bad.length > 0} onClick={g.ready}>Ready</button></>}
          {g.phase === 'over' && !over && <button className="primary" onClick={g.start}>Next round</button>}
        </div>
      </footer>
    </>
  );
}
