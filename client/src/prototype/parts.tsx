// PROTOTYPE, throwaway. Grids and small parts. Each variant decides its own layout.
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { useSecondsLeft } from '../Table';
import { Confirm } from '../Confirm';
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

export function TttBoard({ g, coords }: { g: Game; coords?: boolean }) {
  return (
    <div className={'ttt' + (g.myTurn ? ' live' : '') + (g.line.length ? ' done' : '') + (coords ? ' coords' : '')} role="group" aria-label="Board, 15 by 15">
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
      {coords && <Coords size={N} />}
    </div>
  );
}

function Coords({ size }: { size: number }) {
  const n = Array.from({ length: size }, (_, i) => i);
  return <><span className="cols" aria-hidden>{n.map((i) => <b key={i}>{place(i, size)[0]}</b>)}</span><span className="rows" aria-hidden>{n.map((i) => <b key={i}>{i + 1}</b>)}</span></>;
}

function Hull({ ship }: { ship: Ship }) {
  const L = ship.len * 10;
  const turrets = ship.id === 'battleship' ? [9, 15, 32] : ship.id === 'cruiser' ? [8, 21] : ship.id === 'destroyer' ? [5] : [];
  return (
    <svg viewBox={ship.v ? `0 0 10 ${L}` : `0 0 ${L} 10`} aria-hidden>
      <g transform={ship.v ? 'translate(10 0) rotate(90)' : undefined}>
        {ship.id === 'carrier' ? (
          <><path className="hull" d={`M2 1.6 H${L - 9} L${L - 1.5} 4 V6.4 L${L - 6} 8.6 H2 Z`} /><path className="deck" strokeDasharray="3 2" d={`M4 5 H${L - 6}`} /><rect className="tower" x={L * 0.5} y="6.3" width="8" height="1.9" /></>
        ) : ship.id === 'submarine' ? (
          <><path className="hull" d={`M1.5 5 Q2 2.6 7 2.6 H${L - 7} Q${L - 1.5} 2.6 ${L - 1.5} 5 Q${L - 1.5} 7.4 ${L - 7} 7.4 H7 Q2 7.4 1.5 5 Z`} /><rect className="tower" x={L * 0.45} y="3.7" width="7" height="2.6" rx="1.3" /></>
        ) : (
          <><path className="hull" d={`M1.8 2.2 H${L - 8} Q${L - 3} 3 ${L - 1.2} 5 Q${L - 3} 7 ${L - 8} 7.8 H1.8 Z`} /><rect className="tower" x={L * 0.42} y="3.4" width={ship.len * 1.7} height="3.2" />{turrets.map((x) => <g key={x}><circle className="tower" cx={x} cy="5" r="1.5" /><path className="deck" d={`M${x} 5 h4`} /></g>)}</>
        )}
      </g>
    </svg>
  );
}

interface SeaProps {
  label: string;
  ships: Ship[];
  /** Ships of the other fleet that are only shown because the round is over. */
  revealed?: string[];
  shots: number[];
  all: Ship[];
  last?: number | null;
  aim?: number | null;
  onTap?: (at: number, finger: boolean) => void;
  coords?: boolean;
  g?: Game;
}

/** One grid. With g it is the grid on which you place your own fleet. */
export function Sea({ label, ships, revealed = [], shots, all, last, aim, onTap, coords, g }: SeaProps) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dr: number; dc: number; moved: boolean } | null>(null);
  const cellAt = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { r: Math.floor(((e.clientY - b.top) / b.height) * G), c: Math.floor(((e.clientX - b.left) / b.width) * G) };
  };
  const hit = (at: number) => all.some((s) => shipCells(s).includes(at));
  return (
    <div className={'sea' + (onTap ? ' live' : '') + (coords ? ' coords' : '')} role="group" aria-label={label} ref={box}>
      {Array.from({ length: G * G }, (_, at) => {
        const shot = shots.includes(at);
        const className = (shot ? (hit(at) ? 'hit' : 'miss') : '') + (shot && at === last ? ' last' : '') + (aim === at ? ' aim' : '');
        const text = place(at, G) + (shot ? (hit(at) ? ', hit' : ', miss') : aim === at ? ', aimed' : '');
        return onTap ? <button key={at} className={className} aria-label={text} onClick={(e) => onTap(at, finger(e))} /> : <i key={at} className={className} />;
      })}
      {ships.map((s) => {
        const style = { left: s.c * 10 + '%', top: s.r * 10 + '%', width: (s.v ? 1 : s.len) * 10 + '%', height: (s.v ? s.len : 1) * 10 + '%' };
        const className = 'ship ' + s.id + (isSunk(s, shots) ? ' sunk' : '') + (g?.bad.includes(s.id) ? ' bad' : '') + (drag?.id === s.id ? ' held' : '') + (revealed.includes(s.id) ? ' revealed' : '');
        if (!g) return <span key={s.id} className={className} style={style}><Hull ship={s} /></span>;
        return (
          <button
            key={s.id}
            className={className}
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
            <Hull ship={s} />
          </button>
        );
      })}
      {coords && <Coords size={G} />}
    </div>
  );
}

export const seas = (g: Game) => {
  const sunk = g.foe.filter((s) => isSunk(s, g.shots.you));
  const over = g.phase === 'over';
  return {
    theirs: { label: 'Their sea', ships: over ? g.foe : sunk, revealed: over ? g.foe.filter((s) => !sunk.includes(s)).map((s) => s.id) : [], shots: g.shots.you, all: g.foe, last: g.turn === 'you' || g.log[0]?.by === 'you' ? g.shots.you.at(-1) : null, aim: g.aim, onTap: g.myTurn ? g.tap : undefined },
    mine: { label: 'Your fleet', ships: g.fleet, shots: g.shots.bot, all: g.fleet, last: g.shots.bot.at(-1) },
  };
};

export function Clock({ g }: { g: Game }) {
  return g.deadline === null ? null : <Seconds deadline={g.deadline} total={g.total} />;
}
function Seconds({ deadline, total }: { deadline: number; total: number }) {
  const seconds = Math.ceil(useSecondsLeft(deadline, total));
  return <b className={'time' + (seconds <= 5 ? ' late' : '')} role="timer" aria-label={seconds + ' seconds left'}>{seconds}</b>;
}
export function TimeBar({ g }: { g: Game }) {
  return <Bar deadline={g.deadline ?? 0} total={g.deadline === null ? 0 : g.total} />;
}
function Bar({ deadline, total }: { deadline: number; total: number }) {
  const left = useSecondsLeft(deadline, total);
  return <span className={'timebar' + (total && left <= 5 ? ' late' : '')} style={{ transform: `scaleX(${total ? left / total : 0})` }} />;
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
        <label>Who goes first
          <select value={s.first} onChange={(e) => g.set({ first: e.target.value as Settings['first'] })}>
            <option value="random">Random</option><option value="host">You (host)</option><option value="guest">{NAMES.bot}</option>
          </select>
        </label>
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
