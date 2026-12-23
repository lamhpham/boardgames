// PROTOTYPE, throwaway. Battleship on a pixel art sea, laid out like dautri.com. The pictures are our own.
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../Avatar';
import { Bar2, Clock, ConfirmMove, FirstChoice, NextRound, resultOf, Sea, seas, SettingsPanel, statusOf } from './parts';
import { NAMES, type Game, type Side } from './useGame';

function Captain({ g, side }: { g: Game; side: Side }) {
  const active = g.phase === 'placing' ? side === 'you' : g.phase === 'play' && g.turn === side;
  return (
    <div className={'captain ' + side + (active ? ' active' : '')}>
      <Avatar name={NAMES[side]} />
      <span><b>{side === 'you' ? 'You' : NAMES[side]}</b><small>{g.points[side]} {g.points[side] === 1 ? 'point' : 'points'}</small></span>
      {active && <Clock g={g} />}
    </div>
  );
}

export function SeaBattle({ g }: { g: Game }) {
  const stage = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(0);
  const { theirs, mine } = seas(g);
  const own = g.phase === 'setup' || g.phase === 'placing';
  const over = g.phase === 'over';
  const news = g.log[0];
  const sinks = news?.text.split(' sinks the ')[1];
  const hurt = news?.by === 'bot' && !news.text.endsWith('misses');

  useEffect(() => {
    if (!(sinks || hurt) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const far = sinks ? 7 : 3;
    stage.current?.animate([0, -far, far, -far * 0.6, far * 0.6, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? far / 2 : 0}px)` })), { duration: sinks ? 420 : 260, delay: 380 });
  }, [g.log.length, sinks, hurt]);

  return (
    <>
      <div className={'sb ' + g.phase}>
        <header><Captain g={g} side="you" /><Captain g={g} side="bot" /></header>
        <p className={'hint' + (g.myTurn || g.phase === 'placing' ? ' mine' : '')} aria-live="polite">{g.phase === 'setup' ? 'Choose the settings, then start' : statusOf(g)}</p>
        <div className="waters" ref={stage}>
          {own ? (
            <div className="fit"><Sea {...mine} ships={g.phase === 'setup' ? [] : mine.ships} g={g.phase === 'placing' ? g : undefined} />{g.phase === 'setup' && <SettingsPanel g={g} />}</div>
          ) : (
            <>
              <section className="enemy"><h2>Enemy waters</h2><div className="fit"><Sea {...theirs} /></div></section>
              <section className={'home' + (g.phase === 'play' && g.turn === 'bot' ? ' target' : '')}><h2>Your fleet</h2><div className="fit"><Sea {...mine} /></div></section>
            </>
          )}
        </div>
        {sinks && !own && <p key={g.log.length} className={'sunk-news ' + news.by} aria-hidden>{news.by === 'you' ? `You sank the ${sinks}!` : `Your ${sinks} is sunk!`}</p>}
        {over && seen !== g.round && (
          <section className={'room-panel sb-result ' + (g.result!.winner ?? 'draw')}>
            <header><h1>{resultOf(g).title}<small>{g.result!.why}</small></h1></header>
            <ul>{(['you', 'bot'] as const).map((side) => <li key={side}><Avatar name={NAMES[side]} /><b className="who">{side === 'you' ? 'You' : NAMES[side]}</b>{g.points[side]}</li>)}</ul>
            <div className="settings"><FirstChoice g={g} /></div>
            <footer><button onClick={() => setSeen(g.round)}>See the board</button><NextRound g={g} /></footer>
          </section>
        )}
      </div>
      <footer className={'dock' + (over && seen === g.round ? ' ended' : '')}>
        <Bar2 g={g} />
        <div className="moves">
          {g.phase === 'placing' && <><button onClick={g.shuffle}>Random</button><button className="primary" disabled={g.bad.length > 0} onClick={g.ready}>Ready</button></>}
          <ConfirmMove g={g} />
          {over && seen === g.round && <><FirstChoice g={g} /><NextRound g={g} /></>}
        </div>
      </footer>
    </>
  );
}
