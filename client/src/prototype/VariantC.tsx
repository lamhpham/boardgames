// PROTOTYPE, throwaway. C: night watch. The board takes all the space, and one large button does the move.
import { Avatar } from '../Avatar';
import { Bar2, Clock, MarkShape, resultOf, Sea, seas, SettingsPanel, statusOf, TimeBar, TttBoard } from './parts';
import { G, isSunk, N, place } from './rules';
import { NAMES, type Game, type Side } from './useGame';

function Half({ g, side }: { g: Game; side: Side }) {
  const mark = side === 'you' ? g.mark : g.mark === 'X' ? 'O' : 'X';
  return (
    <div className={'pc-half ' + side + (g.phase === 'play' && g.turn === side ? ' active' : '')}>
      <Avatar name={NAMES[side]} /><b>{side === 'you' ? 'You' : NAMES[side]}</b>{g.game === 'ttt' && <MarkShape mark={mark} />}
    </div>
  );
}

function FleetList({ g }: { g: Game }) {
  const left = g.foe.filter((s) => !isSunk(s, g.shots.you)).length;
  return (
    <section className="pc-fleet">
      <h2>{left} {left === 1 ? 'ship' : 'ships'} to sink</h2>
      <ul>{g.foe.map((s) => <li key={s.id} className={isSunk(s, g.shots.you) ? 'gone' : ''} aria-label={s.name + (isSunk(s, g.shots.you) ? ', sunk' : '')}><span>{s.name}</span><i>{Array.from({ length: s.len }, (_, i) => <u key={i} />)}</i></li>)}</ul>
    </section>
  );
}

export function VariantC({ g }: { g: Game }) {
  if (g.phase === 'setup') return <><div className="pc"><SettingsPanel g={g} /></div><footer className="dock"><Bar2 g={g} /></footer></>;
  const { theirs, mine } = seas(g);
  const placing = g.phase === 'placing';
  const over = g.phase === 'over';
  const act = g.game === 'ttt' ? 'Place ' + g.mark : 'Fire';
  return (
    <>
      <div className={'pc ' + g.game + '-game ' + g.phase + (g.mark === 'O' ? ' you-o' : '')}>
        <header className="pc-top">
          <Half g={g} side="you" />
          <strong aria-label={`Score: you ${g.points.you}, they ${g.points.bot}`}>{g.points.you} : {g.points.bot}</strong>
          <Half g={g} side="bot" />
          <TimeBar g={g} />
        </header>
        <div className="fit">{g.game === 'ttt' ? <TttBoard g={g} coords /> : placing ? <Sea {...mine} g={g} coords /> : <Sea {...theirs} coords />}</div>
        {!placing && (
          <aside className="pc-rail">
            {g.game === 'ships' && <><FleetList g={g} /><section className="pc-mine"><h2>Your fleet</h2><Sea {...mine} /></section></>}
            <section className="pc-log"><h2>Moves</h2><ol reversed>{g.log.map((x, i) => <li key={g.log.length - i} className={x.by}>{x.by === 'you' ? 'You' : 'They'}: {x.text}</li>)}</ol></section>
          </aside>
        )}
      </div>
      <footer className={'dock pc-dock' + (over ? ' over ' + (g.result!.winner ?? 'draw') : '')}>
        <Bar2 g={g} />
        <p aria-live="polite">{over ? <><b>{resultOf(g).title}</b> {g.result!.why}</> : statusOf(g).replace('Tap again to', 'Press the button, or tap again, to')}</p>
        {placing ? <><button onClick={g.shuffle}>Random</button><button className="primary" disabled={g.bad.length > 0} onClick={g.ready}>Ready</button></>
          : over ? <><Clock g={g} /><button className="primary" onClick={g.start}>Next round</button></>
          : <button className="primary pc-fire" disabled={g.aim === null} onClick={g.confirm}>{g.aim === null ? act : act + ' at ' + place(g.aim, g.game === 'ttt' ? N : G)}</button>}
      </footer>
    </>
  );
}
