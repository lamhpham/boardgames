import { useRef, useState, type ReactNode } from 'react';
import { PLACING_SECONDS, touchingShips, type BattleshipView, type Ship } from '@cards/engine';
import { Avatar } from './Avatar';
import { DuelResult } from './DuelResult';
import { MovableShips } from './MovableShips';
import type { DuelProps } from './Room';
import { Sea, Ships } from './Sea';
import { TimeLeft } from './Table';

const OWN_WATER = 47;
const ENEMY_WATER = 11;

/** Two seas drawn as pixel art. Before the shooting there is only your own. */
export function Battleship({ room, table, nameOf, act, bar, panel, nextRound }: DuelProps<BattleshipView>) {
  const { you } = room;
  /** Your Fleet as you just left it, until the server has answered. */
  const [draft, setDraft] = useState<Ship[] | null>(null);
  const changes = useRef(0);
  const placing = table?.placing ?? false;
  const isReady = (id: string) => table?.seats.some((s) => s.id === id && s.ready) ?? false;
  const locked = isReady(you);
  const fleet = (placing && !locked && draft) || (table?.fleets[you] ?? []);
  const enemy = table?.seats.find((s) => s.id !== you)?.id ?? '';
  const touching = touchingShips(fleet).length > 0;

  async function arrange(next: Ship[]) {
    const change = ++changes.current;
    setDraft(next);
    await act({ type: 'arrange', fleet: next });
    // The new view comes before the answer. An older answer must not undo a newer change.
    if (change === changes.current) setDraft(null);
  }

  const other = room.players.find((p) => p.id !== you);
  let status: ReactNode = 'Hide your fleet, then find the other one.';
  if (table?.result) status = <DuelResult table={table} you={you} nameOf={nameOf} />;
  else if (placing && locked) status = `Your fleet is locked. Waiting for ${nameOf(enemy)}.`;
  else if (placing) status = touching ? 'Ships cannot touch. Move the red ones.' : 'Drag a ship to move it. Tap it to turn it.';
  else if (table) status = 'Both fleets are in place.';

  function captain(id: string, connected: boolean) {
    const points = table?.points[id] ?? 0;
    const busy = placing && !isReady(id);
    let about = points + (points === 1 ? ' point' : ' points');
    if (placing) about = busy ? 'Placing' : '✓ Ready';
    if (!connected) about = 'Reconnecting';
    return (
      <li className={busy ? 'active' : ''}>
        <Avatar name={nameOf(id)} />
        <span><b>{id === you ? 'You' : nameOf(id)}</b><small>{about}</small></span>
        {/* Both have the same time, so one clock is enough. */}
        {placing && id === you && room.deadline !== null && <TimeLeft deadline={room.deadline} total={PLACING_SECONDS} />}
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
        <p className={'orders' + (placing && !locked ? ' mine' : '')} aria-live="polite"><span>{status}</span></p>
        <div className="waters">
          {!table || placing ? (
            <div className="fit">
              <Sea label="Your fleet" seed={OWN_WATER}>
                {placing && !locked ? <MovableShips fleet={fleet} onChange={(next) => void arrange(next)} /> : <Ships fleet={fleet} />}
              </Sea>
            </div>
          ) : (
            <>
              <section className="enemy-sea"><h2>Enemy waters</h2><div className="fit"><Sea label="Enemy waters" seed={ENEMY_WATER}><Ships fleet={table.fleets[enemy] ?? []} /></Sea></div></section>
              <section><h2>Your fleet</h2><div className="fit"><Sea label="Your fleet" seed={OWN_WATER}><Ships fleet={fleet} /></Sea></div></section>
            </>
          )}
          {panel}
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
          {!table?.playing && nextRound}
        </div>
      </footer>
    </>
  );
}
