import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isSunk, PLACING_SECONDS, SEA_SIZE, shipSquares, touchingShips, type BattleshipView, type Ship, type Shot } from '@cards/engine';
import { Avatar } from './Avatar';
import { DuelResult } from './DuelResult';
import { MovableShips } from './MovableShips';
import type { DuelProps } from './Room';
import { reducedMotion, Sea, Ships } from './Sea';
import { SeaSquares } from './SeaSquares';
import { squareName } from './squares';
import { TimeLeft } from './Table';

const OWN_WATER = 47;
const ENEMY_WATER = 11;

/** As long as the slowest effect of a Shot in style.css: the banner. */
const SHOW_MS = 2100;

const REASONS = { sunk: 'The whole fleet is sunk.' };

/** Two seas drawn as pixel art. Before the shooting there is only your own. */
export function Battleship({ room, table, nameOf, act, bar, panel, nextRound }: DuelProps<BattleshipView>) {
  const { you } = room;
  /** Your Fleet as you just left it, until the server has answered. */
  const [draft, setDraft] = useState<Ship[] | null>(null);
  const changes = useRef(0);
  const waters = useRef<HTMLDivElement>(null);
  const [aimed, setAimed] = useState({ round: 0, shots: 0, square: -1 });
  const placing = table?.placing ?? false;
  const isReady = (id: string) => table?.seats.some((s) => s.id === id && s.ready) ?? false;
  const locked = isReady(you);
  const fleet = (placing && !locked && draft) || (table?.fleets[you] ?? []);
  const enemy = table?.seats.find((s) => s.id !== you)?.id ?? '';
  const touching = touchingShips(fleet).length > 0;
  const enemyFleet = table?.fleets[enemy] ?? [];
  const shots = table?.shots ?? [];
  const myShots = shots.filter((shot) => shot.by === you);
  const enemyShots = shots.filter((shot) => shot.by !== you);
  const myTurn = table?.turn === you;

  const round = table?.round ?? 0;
  /** How many Shots of this Round need no more effects. Those in the first view of a connection were fired before it. */
  const [shown, setShown] = useState({ connection: room.connection, round, shots: shots.length });
  if (shown.connection !== room.connection) setShown({ connection: room.connection, round, shots: shots.length });
  else if (shown.round !== round) setShown({ ...shown, round, shots: 0 });
  const fresh = shots.slice(shown.shots);
  useEffect(() => {
    if (shots.length <= shown.shots) return;
    const timer = setTimeout(() => setShown((s) => ({ ...s, shots: shots.length })), reducedMotion() ? 0 : SHOW_MS);
    return () => clearTimeout(timer);
  }, [round, shots.length, shown.shots]);

  /** The ship that this Shot sank. */
  const sunkBy = (shot: Shot) => {
    const until = shots.slice(0, shots.indexOf(shot) + 1).filter((s) => s.by === shot.by);
    return (shot.by === you ? enemyFleet : fleet).find((ship) => shipSquares(ship).includes(shot.square) && isSunk(ship, until));
  };
  const sinkings = fresh.filter(sunkBy);
  const lastSinking = sinkings.length ? shots.indexOf(sinkings.at(-1)!) : -1;
  useEffect(() => {
    if (lastSinking < 0 || reducedMotion()) return;
    const path = [[0, 0], [-7, 3], [7, 0], [-4, 3], [4, 0], [0, 0]];
    // It starts when the shell lands.
    waters.current!.animate(path.map(([x, y]) => ({ translate: `${x}px ${y}px` })), { duration: 420, delay: 380 });
  }, [lastSinking]);

  /** The result waits for the last explosion. */
  const result = fresh.length ? null : table?.result;
  const openPanel = table?.result && !result ? null : panel;
  // Only until the next Shot, so an old choice never comes back.
  const aim = myTurn && aimed.round === table.round && aimed.shots === shots.length ? aimed.square : null;

  const fire = (square: number) => void act({ type: 'fire', square });
  function press(square: number) {
    if (!table || myShots.some((shot) => shot.square === square)) return;
    if (aim === square) fire(square);
    else setAimed({ round: table.round, shots: shots.length, square });
  }

  /** What the last Shot did, and who shoots now. */
  function shooting(turn: string | null) {
    const last = shots.at(-1);
    let news = '';
    if (last) {
      const mine = last.by === you;
      const at = squareName(last.square, SEA_SIZE);
      const sunk = sunkBy(last);
      let did = last.hit ? `hit ${at}` : `missed at ${at}`;
      if (sunk) did = `sank ${mine ? 'the' : 'your'} ${sunk.id}`;
      news = `${mine ? 'You' : nameOf(last.by)} ${did}. `;
    }
    if (turn === null) return news;
    const again = last?.by === turn;
    if (turn === you) return news + (again ? 'Shoot again.' : 'Your turn. Choose a square.');
    return news + (again ? 'They shoot again.' : `${nameOf(turn)}’s turn.`);
  }

  async function arrange(next: Ship[]) {
    const change = ++changes.current;
    setDraft(next);
    await act({ type: 'arrange', fleet: next });
    // The new view comes before the answer. An older answer must not undo a newer change.
    if (change === changes.current) setDraft(null);
  }

  const other = room.players.find((p) => p.id !== you);
  let status: ReactNode = 'Hide your fleet, then find the other one.';
  if (table && result) status = <DuelResult table={table} you={you} nameOf={nameOf} reasons={REASONS} />;
  else if (placing && locked) status = `Your fleet is locked. Waiting for ${nameOf(enemy)}.`;
  else if (placing) status = touching ? 'Ships cannot touch. Move the red ones.' : 'Drag a ship to move it. Tap it to turn it.';
  else if (aim !== null) status = `Tap again to fire at ${squareName(aim, SEA_SIZE)}.`;
  else if (table) status = shooting(table.turn);

  function captain(id: string, connected: boolean) {
    const points = table?.points[id] ?? 0;
    const busy = placing ? !isReady(id) : table?.turn === id;
    // While placing, both have the same time, so one clock is enough.
    const seconds = placing ? (id === you ? PLACING_SECONDS : null) : busy ? room.settings.responseSeconds : null;
    let about = points + (points === 1 ? ' point' : ' points');
    if (placing) about = busy ? 'Placing' : '✓ Ready';
    if (!connected) about = 'Reconnecting';
    return (
      <li className={busy ? 'active' : ''} aria-current={table?.turn === id}>
        <Avatar name={nameOf(id)} />
        <span><b>{id === you ? 'You' : nameOf(id)}</b><small>{about}</small></span>
        {seconds !== null && room.deadline !== null && <TimeLeft deadline={room.deadline} total={seconds} />}
      </li>
    );
  }

  return (
    <>
      <div className="naval">
        <ul className="captains" aria-label="Players">
          {captain(you, true)}
          {other ? captain(other.id, other.connected) : <li className="empty"><span className="avatar" /><span><b>Empty seat</b></span></li>}
        </ul>
        <p className={'orders' + ((placing && !locked) || myTurn ? ' mine' : '')} aria-live="polite"><span>{status}</span></p>
        <div className="waters" ref={waters}>
          {!table || placing ? (
            <div className="fit">
              <Sea label="Your fleet" seed={OWN_WATER}>
                {placing && !locked ? <MovableShips fleet={fleet} onChange={(next) => void arrange(next)} /> : <Ships fleet={fleet} />}
              </Sea>
            </div>
          ) : (
            <>
              <section className={'enemy-sea' + (myTurn ? ' my-turn' : '')}>
                <h2>Enemy waters</h2>
                <div className="fit">
                  <Sea label="Enemy waters" seed={ENEMY_WATER}>
                    <Ships fleet={enemyFleet} shots={myShots} fresh={fresh} />
                    <SeaSquares fleet={enemyFleet} shots={myShots} fresh={fresh} known={!table.playing} aim={aim} onPress={myTurn ? press : undefined} inert={openPanel !== null} />
                  </Sea>
                </div>
              </section>
              <section className={table.playing && !myTurn ? 'under-fire' : ''}>
                <h2>Your fleet</h2>
                <div className="fit">
                  <Sea label="Your fleet" seed={OWN_WATER}>
                    <Ships fleet={fleet} shots={enemyShots} fresh={fresh} />
                    <SeaSquares fleet={fleet} shots={enemyShots} fresh={fresh} known inert={openPanel !== null} />
                  </Sea>
                </div>
              </section>
            </>
          )}
          {/* The line above the seas says the same. */}
          <div className="sinkings" aria-hidden>
            {sinkings.map((shot) => <p key={shots.indexOf(shot)} className={shot.by === you ? '' : 'loss'}>{shot.by === you ? `You sank the ${sunkBy(shot)!.id}!` : `Your ${sunkBy(shot)!.id} is sunk!`}</p>)}
          </div>
          {openPanel}
        </div>
      </div>
      <footer className="dock two-rows">
        {bar}
        <div className="moves">
          {placing && (
            <>
              <button disabled={locked} onClick={() => void act({ type: 'random' })}>Random</button>
              <button className="primary" disabled={locked || touching} onClick={() => void act({ type: 'ready' })}>{locked ? '✓ Ready' : 'Ready'}</button>
            </>
          )}
          {table?.playing && !placing && (
            <button className="primary confirm-move" disabled={aim === null} onClick={() => fire(aim!)}>{aim === null ? 'Fire' : 'Fire at ' + squareName(aim, SEA_SIZE)}</button>
          )}
          {!table?.playing && nextRound}
        </div>
      </footer>
    </>
  );
}
