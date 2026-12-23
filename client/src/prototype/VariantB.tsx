// PROTOTYPE, throwaway. B: a school notebook. The page is the board, the margin keeps the score,
// and on a phone Battleship has two pages that turn by themselves.
import { useState } from 'react';
import { Bar2, Clock, MarkShape, resultOf, Sea, seas, SettingsPanel, statusOf, TttBoard } from './parts';
import { NAMES, type Game, type Side } from './useGame';

/** Points as pen strokes, in bundles of five. */
function Tally({ n }: { n: number }) {
  return (
    <span className="tally" role="img" aria-label={n + (n === 1 ? ' point' : ' points')}>
      {n === 0 && <small>No points yet</small>}
      {Array.from({ length: Math.ceil(n / 5) }, (_, i) => {
        const here = Math.min(5, n - i * 5);
        return <svg key={i} viewBox="0 0 26 20">{Array.from({ length: Math.min(4, here) }, (_, k) => <path key={k} d={`M${4 + k * 5} 3 L${3 + k * 5} 17`} />)}{here === 5 && <path d="M0 14 L24 5" />}</svg>;
      })}
    </span>
  );
}

function Name({ g, side }: { g: Game; side: Side }) {
  const mark = side === 'you' ? g.mark : g.mark === 'X' ? 'O' : 'X';
  const active = g.phase === 'play' && g.turn === side;
  return (
    <div className={'pb-name ' + side + (active ? ' active' : '')}>
      <b>{side === 'you' ? 'You' : NAMES[side]}</b>
      {g.game === 'ttt' && <MarkShape mark={mark} at={3} />}
      <Tally n={g.points[side]} />
      {active && <Clock g={g} />}
    </div>
  );
}

export function VariantB({ g }: { g: Game }) {
  const [turned, setTurned] = useState<{ on: string; page: string } | null>(null);
  const { theirs, mine } = seas(g);
  const on = g.phase + g.turn + g.round;
  // Turning a page by hand lasts until the turn changes.
  const page = turned?.on === on ? turned.page : g.phase === 'placing' || (g.phase === 'play' && g.turn === 'bot') ? 'mine' : 'theirs';
  return (
    <>
      <div className={'pb ' + g.game + '-game ' + g.phase + (g.mark === 'O' ? ' you-o' : '')}>
        {g.phase === 'setup' ? <SettingsPanel g={g} /> : (
          <>
            <aside className="pb-margin">
              <Name g={g} side="you" /><Name g={g} side="bot" />
              {g.phase === 'placing' && <p>Time to place your ships: <Clock g={g} /></p>}
            </aside>
            <p className={'pb-line' + (g.phase === 'over' ? ' over ' + (g.result!.winner ?? 'draw') : '')} aria-live="polite">
              {g.phase === 'over' ? <><b>{resultOf(g).title}.</b> {g.result!.why}.</> : statusOf(g)}
            </p>
            {g.game === 'ttt' ? <div className="fit"><div className="pb-paper" /><TttBoard g={g} /></div> : (
              <div className="pb-pages" data-page={page}>
                {g.phase !== 'placing' && (
                  <div className="pb-tabs" role="group" aria-label="Page">
                    {[['theirs', 'Their sea'], ['mine', 'Your fleet']].map(([id, text]) => <button key={id} aria-pressed={page === id} onClick={() => setTurned({ on, page: id })}>{text}</button>)}
                  </div>
                )}
                {g.phase !== 'placing' && <section className="theirs"><h2>Their sea</h2><div className="fit"><Sea {...theirs} coords /></div></section>}
                <section className="mine"><h2>Your fleet</h2><div className="fit"><Sea {...mine} coords g={g.phase === 'placing' ? g : undefined} /></div></section>
              </div>
            )}
          </>
        )}
      </div>
      <footer className="dock">
        <Bar2 g={g} />
        <div className="moves">
          {g.phase === 'placing' && <><button onClick={g.shuffle}>Random</button><button className="primary" disabled={g.bad.length > 0} onClick={g.ready}>Ready</button></>}
          {g.phase === 'over' && <><Clock g={g} /><button className="primary" onClick={g.start}>Next round</button></>}
        </div>
      </footer>
    </>
  );
}
