// PROTOTYPE, throwaway. Tic-tac-toe in a school notebook. The page is the board and the margin keeps the score.
import { Bar2, Clock, ConfirmMove, FirstChoice, MarkShape, NextRound, resultOf, SettingsPanel, statusOf, TttBoard } from './parts';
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
      {g.phase !== 'setup' && <MarkShape mark={mark} at={3} />}
      <Tally n={g.points[side]} />
      {active && <Clock g={g} />}
    </div>
  );
}

export function Notebook({ g }: { g: Game }) {
  const over = g.phase === 'over';
  return (
    <>
      <div className={'pb' + (g.mark === 'O' ? ' you-o' : '')}>
        <aside className="pb-margin"><Name g={g} side="you" /><Name g={g} side="bot" /></aside>
        <p className={'pb-line' + (over ? ' over ' + (g.result!.winner ?? 'draw') : '')} aria-live="polite">
          {over ? <><b>{resultOf(g).title}.</b> {g.result!.why}.</> : g.phase === 'setup' ? 'Choose the settings, then start.' : statusOf(g)}
        </p>
        {/* The same page before and during a round, so nothing jumps when it starts. */}
        <div className="fit"><div className="pb-paper" /><TttBoard g={g} />{g.phase === 'setup' && <SettingsPanel g={g} />}</div>
      </div>
      <footer className={'dock' + (over ? ' ended' : '')}>
        <Bar2 g={g} />
        <div className="moves"><ConfirmMove g={g} />{over && <><FirstChoice g={g} /><NextRound g={g} /></>}</div>
      </footer>
    </>
  );
}
