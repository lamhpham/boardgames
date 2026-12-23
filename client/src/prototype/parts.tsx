// PROTOTYPE, throwaway. Grids and small parts. Each variant decides its own layout.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { useSecondsLeft } from '../Table';
import { Confirm } from '../Confirm';
import { blastPicture, firePicture, paintWater, paintWaves, shipPicture, splashPicture } from './pixels';
import { G, isSunk, N, place, shipCells, type Mark, type Ship } from './rules';
import { NAMES, type Game, type Settings } from './useGame';

const finger = (e: { nativeEvent: Event }) => ['touch', 'pen'].includes((e.nativeEvent as globalThis.PointerEvent).pointerType);

export function MarkShape({ mark, at = 0 }: { mark: Mark; at?: number }) {
  // A little different each time, like handwriting. Only the notebook shows it.
  const w = (n: number) => ((at * 7 + n * 13) % 9) / 9 - 0.5;
  return (
    <svg className={'mark ' + mark.toLowerCase()} viewBox="0 0 20 20" aria-hidden style={{ '--tilt': w(1) * 16 + 'deg' } as CSSProperties}>
      {mark === 'X' ? (
        <><path d={`M4 ${4 + w(2) * 2} Q${10 + w(3) * 3} ${9 + w(4) * 2} 16 16`} pathLength="1" /><path d={`M16 ${4 + w(5) * 2} Q${10 + w(6) * 3} ${11 + w(7) * 2} 4 16`} pathLength="1" /></>
      ) : <path d={`M${11 + w(2) * 2} 3.6 C4 2.8 2.6 10 5 14 S15 17.6 16.6 11 S13.5 3.6 9.5 4`} pathLength="1" />}
    </svg>
  );
}

export function TttBoard({ g }: { g: Game }) {
  return (
    <div className={'ttt' + (g.myTurn ? ' live' : '') + (g.line.length ? ' done' : '')} role="group" aria-label="Board, 15 by 15">
      {g.cells.map((cell, at) => {
        const ghost = g.aim === at;
        return (
          <button
            key={at}
            className={(at === g.last ? 'last ' : '') + (g.line.includes(at) ? 'won ' : '') + (ghost ? 'aim' : '')}
            aria-label={place(at, N) + (cell ? ', ' + cell : ghost ? ', chosen' : '')}
            onClick={(e) => g.tap(at, finger(e))}
          >
            {cell ? <MarkShape mark={cell} at={at} /> : g.myTurn && <MarkShape mark={g.mark} at={at} />}
          </button>
        );
      })}
    </div>
  );
}

/** Moving water, drawn a few times a second so that it looks like pixel art. */
function Water({ seed }: { seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    const still = document.createElement('canvas');
    still.width = still.height = 160;
    paintWater(still.getContext('2d')!, seed);
    let step = 0;
    const paint = () => { c.drawImage(still, 0, 0); paintWaves(c, step++, seed); };
    paint();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(paint, 190);
    return () => clearInterval(timer);
  }, [seed]);
  return <canvas ref={ref} width="160" height="160" aria-hidden />;
}

interface SeaProps {
  label: string;
  seed: number;
  ships: Ship[];
  /** Ships of the other fleet that are only shown because the round is over. */
  revealed?: string[];
  shots: number[];
  all: Ship[];
  last?: number | null;
  aim?: number | null;
  onTap?: (at: number, finger: boolean) => void;
  g?: Game;
}
const spot = (at: number): CSSProperties => ({ left: (at % G) * 10 + '%', top: Math.floor(at / G) * 10 + '%' });

/** One grid. With g it is the grid on which you place your own fleet. */
export function Sea({ label, seed, ships, revealed = [], shots, all, last, aim, onTap, g }: SeaProps) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dr: number; dc: number; moved: boolean } | null>(null);
  const cellAt = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { r: Math.floor(((e.clientY - b.top) / b.height) * G), c: Math.floor(((e.clientX - b.left) / b.width) * G) };
  };
  const hit = (at: number) => all.some((s) => shipCells(s).includes(at));
  const sunkCells = all.filter((s) => isSunk(s, shots)).flatMap(shipCells);
  const art = (s: Ship, burnt = false): CSSProperties => ({ backgroundImage: `url(${shipPicture(s.id, s.len, s.v, burnt)})` });
  return (
    <div className={'sea' + (onTap ? ' live' : '')} role="group" aria-label={label} ref={box}>
      <Water seed={seed} />
      <div className="lines" />
      {ships.map((s) => {
        const style = { left: s.c * 10 + '%', top: s.r * 10 + '%', width: (s.v ? 1 : s.len) * 10 + '%', height: (s.v ? s.len : 1) * 10 + '%' };
        const className = 'ship' + (g?.bad.includes(s.id) ? ' bad' : '') + (drag?.id === s.id ? ' held' : '') + (revealed.includes(s.id) ? ' revealed' : '');
        const sunk = isSunk(s, shots);
        if (!g) return <span key={s.id} className={className} style={style}>{!(sunk && onTap) && <i style={art(s)} />}{sunk && <i className="burnt" style={art(s, true)} />}</span>;
        return (
          <button
            key={s.id}
            className={className}
            data-ship={s.id}
            style={style}
            aria-label={`${s.name}, ${s.len} squares, at ${place(s.r * G + s.c, G)}. Press to turn, arrow keys to move.`}
            onKeyDown={(e) => {
              const by = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
              if (by) { e.preventDefault(); g.moveShip(s.id, { r: s.r + by[0], c: s.c + by[1] }); }
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.moveShip(s.id, { v: !s.v }); }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const at = cellAt(e);
              setDrag({ id: s.id, dr: at.r - s.r, dc: at.c - s.c, moved: false });
            }}
            onPointerMove={(e) => {
              if (drag?.id !== s.id) return;
              const at = cellAt(e);
              const to = { r: at.r - drag.dr, c: at.c - drag.dc };
              if (to.r === s.r && to.c === s.c) return;
              setDrag({ ...drag, moved: true });
              g.moveShip(s.id, to);
            }}
            onPointerUp={() => {
              if (drag && !drag.moved) g.moveShip(s.id, { v: !s.v });
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)}
          >
            <i style={art(s)} />
          </button>
        );
      })}
      <div className="effects" aria-hidden>
        {shots.map((at) => (hit(at)
          ? <span key={at} style={spot(at)} className={'scorch' + (sunkCells.includes(at) ? ' out' : '')}><i className="fire" style={{ backgroundImage: `url(${firePicture()})`, animationDelay: `${-(at % 4) * 0.13}s, 0.45s` }} />{sunkCells.includes(at) && <i className="smoke" style={{ animationDelay: (at % 5) * 0.4 + 's' }} />}</span>
          : <span key={at} style={spot(at)} className="miss"><i /></span>))}
        {last != null && (
          <span key={'last' + last} style={spot(last)} className="impact">
            <i className="ball" /><i className={hit(last) ? 'blast' : 'splash'} style={{ backgroundImage: `url(${hit(last) ? blastPicture() : splashPicture()})` }} />
          </span>
        )}
      </div>
      <div className="cells">
        {Array.from({ length: G * G }, (_, at) => {
          const shot = shots.includes(at);
          if (!onTap) return null;
          return (
            <button key={at} data-shot={shot || undefined} className={aim === at ? 'aim' : ''} aria-label={place(at, G) + (shot ? (hit(at) ? ', hit' : ', miss') : aim === at ? ', aimed' : '')} onClick={(e) => onTap(at, finger(e))}>
              {aim === at && <svg viewBox="0 0 16 16" aria-hidden shapeRendering="crispEdges"><path d="M1 5V1H5 M11 1H15V5 M15 11V15H11 M5 15H1V11" /><path className="cross" d="M8 3V6 M8 10V13 M3 8H6 M10 8H13 M5 5H11V11H5Z" /></svg>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const seas = (g: Game) => {
  const sunk = g.foe.filter((s) => isSunk(s, g.shots.you));
  const over = g.phase === 'over';
  return {
    theirs: { label: 'Enemy waters', seed: 11, ships: over ? g.foe : sunk, revealed: over ? g.foe.filter((s) => !sunk.includes(s)).map((s) => s.id) : [], shots: g.shots.you, all: g.foe, last: g.log.some((x) => x.by === 'you') ? g.shots.you.at(-1) : null, aim: g.aim, onTap: g.myTurn ? g.tap : undefined },
    mine: { label: 'Your fleet', seed: 47, ships: g.fleet, shots: g.shots.bot, all: g.fleet, last: g.log.some((x) => x.by === 'bot') ? g.shots.bot.at(-1) : null },
  };
};

export function Clock({ g }: { g: Game }) {
  return g.deadline === null ? null : <Seconds deadline={g.deadline} total={g.total} />;
}
function Seconds({ deadline, total }: { deadline: number; total: number }) {
  const seconds = Math.ceil(useSecondsLeft(deadline, total));
  return <b className={'time' + (seconds <= 5 ? ' late' : '')} role="timer" aria-label={seconds + ' seconds left'}>{seconds}</b>;
}

export function statusOf(g: Game) {
  const them = NAMES.bot;
  const last = g.log[0];
  if (g.phase === 'placing') return g.bad.length ? 'Ships cannot touch. Move the red ones.' : 'Drag a ship to move it. Tap it to turn it.';
  if (g.phase === 'over') return resultOf(g).title + '. ' + g.result!.why + '.';
  const news = g.game === 'ships' && last ? (last.by === 'you' ? 'You: ' : 'They: ') + last.text + '. ' : '';
  if (!g.myTurn) return news + (g.game === 'ttt' ? `${them} is thinking` : `${them} is aiming`);
  if (g.aim !== null) return g.game === 'ttt' ? 'Tap again to place your ' + g.mark : 'Tap again to fire at ' + place(g.aim, G);
  return news + (g.game === 'ttt' ? `Your turn. You are ${g.mark}.` : last?.by === 'you' ? 'Shoot again.' : 'Your turn. Choose a square.');
}

export const resultOf = (g: Game) => {
  const winner = g.result?.winner;
  return { title: winner === 'you' ? 'You win round ' + g.round : winner === 'bot' ? NAMES.bot + ' wins round ' + g.round : 'Round ' + g.round + ' is a draw' };
};

export function SettingsPanel({ g }: { g: Game }) {
  const s = g.settings;
  const name = g.game === 'ttt' ? 'Tic-tac-toe' : 'Battleship';
  return (
    <section className="room-panel" aria-label="Room">
      <header><h1>{name} room<small>{g.game === 'ttt' ? '15×15 board. Five in a row wins.' : 'Five ships each. Sink them all.'}</small></h1><span>2 of 2</span></header>
      <div className="settings">
        <FirstChoice g={g} />
        <label>Response time
          <select value={String(s.seconds)} onChange={(e) => g.set({ seconds: e.target.value === 'null' ? null : Number(e.target.value) })}>
            {[10, 20, 30, null].map((n) => <option key={n} value={String(n)}>{n ? n + ' seconds' : 'No limit'}</option>)}
          </select>
        </label>
        {g.game === 'ships' && (
          <label>After a hit
            <select value={String(s.hitAgain)} onChange={(e) => g.set({ hitAgain: e.target.value === 'true' })}>
              <option value="true">Shoot again</option><option value="false">Turn ends</option>
            </select>
          </label>
        )}
      </div>
      <footer><p>{g.game === 'ttt' ? 'Whoever goes first plays X.' : 'Everyone has 60 seconds to place their ships.'}</p><button onClick={() => g.start()} className="primary">Start round</button></footer>
    </section>
  );
}

/** The host decides before the first round, and again after each one. */
export function FirstChoice({ g }: { g: Game }) {
  return (
    <label className="first">Who goes first
      <select value={g.settings.first} onChange={(e) => g.set({ first: e.target.value as Settings['first'] })}>
        <option value="random">Random</option><option value="host">You (host)</option><option value="guest">{NAMES.bot}</option>
      </select>
    </label>
  );
}

export function NextRound({ g }: { g: Game }) {
  return <button className="primary next-round" onClick={g.start}>Next round <Clock g={g} /></button>;
}

export function ConfirmMove({ g }: { g: Game }) {
  if (g.phase !== 'play') return null;
  const [text, size] = g.game === 'ttt' ? ['Place ' + g.mark, N] : ['Fire', G];
  return <button className={'primary confirm-move for-' + g.game} disabled={g.aim === null} onClick={g.confirm}>{g.aim === null ? text : text + ' at ' + place(g.aim, size)}</button>;
}

/** Leave, and Give up with its question. */
export function Bar2({ g, children }: { g: Game; children?: ReactNode }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button onClick={g.leave}>Leave</button>
      {(g.phase === 'play' || g.phase === 'placing') && <button onClick={() => setAsking(true)}>Give up</button>}
      {children}
      {asking && <Confirm text={`Give up this round? ${NAMES.bot} gets the point.`} yes="Give up" onYes={g.giveUp} onClose={() => setAsking(false)}>{null}</Confirm>}
    </>
  );
}
