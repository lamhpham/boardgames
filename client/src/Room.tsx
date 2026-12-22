import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEAL_SECONDS, GAMES, TURN_SECONDS, type RoomView, type TableView } from '@cards/engine';
import type { Run } from './App';
import { Blackjack } from './Blackjack';
import { Poker } from './Poker';
import { Rules } from './Rules';
import { TienLen } from './TienLen';

export interface TableProps<View> {
  table: View;
  you: string;
  nameOf: (id: string) => string;
  act: (action: unknown) => Promise<string | null>;
}

// In Tien Len, "out" also covers players who finished the round, and they did play.
const isInPlay = (table: TableView, id: string) => table.seats.some((s) => s.id === id && !('left' in s ? s.left : s.out));

export function Room({ room, run, leave }: { room: RoomView & { deadline: number | null }; run: Run; leave: () => void }) {
  const { table, you } = room;
  const rules = useRef<HTMLDialogElement>(null);
  const props = {
    you,
    nameOf: (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Player who left',
    act: (action: unknown) => run('act', action),
  };
  const waitingFor = table && !isInPlay(table, you) && (table.game === 'tienlen' ? table.playing && 'round' : table.matchActive && 'match');

  return (
    <main className="room">
      <header className="bar">
        <h1>{GAMES[room.game].name}</h1>
        <button onClick={() => rules.current?.showModal()}>Rules</button>
        <button onClick={leave}>Leave</button>
      </header>
      {waitingFor && <p className="note">You are watching. You join when this {waitingFor} ends.</p>}
      {table?.playing && <WhoIsHere room={room} table={table} />}
      {room.players.some((p) => !p.connected) && (
        <p className="note">Reconnecting: {room.players.filter((p) => !p.connected).map((p) => p.name).join(', ')}</p>
      )}
      {table?.game === 'tienlen' && <TienLen {...props} table={table} />}
      {table?.game === 'blackjack' && <Blackjack {...props} table={table} />}
      {table?.game === 'poker' && <Poker {...props} table={table} />}
      {room.deadline !== null && (
        table?.playing
          ? <Clock deadline={room.deadline} total={TURN_SECONDS} />
          : <Clock deadline={room.deadline} total={DEAL_SECONDS} label="Next round in " />
      )}
      {!table?.playing && <RoomPanel room={room} run={run} />}
      <dialog ref={rules} aria-label="Rules">
        <Rules game={room.game} />
        <form method="dialog"><button className="primary">Close rules</button></form>
      </dialog>
    </main>
  );
}

function WhoIsHere({ room, table }: { room: RoomView; table: TableView }) {
  const names = (players: RoomView['players']) => players.map((p) => (p.id === room.you ? 'you' : p.name)).join(', ');
  const watching = room.players.filter((p) => !isInPlay(table, p.id));
  return (
    <p>
      Host: {names(room.players.filter((p) => p.id === room.hostId))}
      {watching.length > 0 && '. Watching: ' + names(watching)}
    </p>
  );
}

function Clock({ deadline, total, label = '' }: { deadline: number; total: number; label?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.min(total, Math.max(0, (deadline - now) / 1000));
  return (
    <div className="clock" role="timer">
      <span style={{ width: (seconds / total) * 100 + '%' }} />
      <b>{label}{Math.ceil(seconds)} seconds</b>
    </div>
  );
}

function RoomPanel({ room, run }: { room: RoomView; run: Run }) {
  const [copied, setCopied] = useState(false);
  const { table, you, hostId } = room;
  const me = room.players.find((p) => p.id === you)!;
  const hostName = room.players.find((p) => p.id === hostId)?.name;
  const midMatch = table !== null && table.game !== 'tienlen' && table.matchActive;
  const [firstStart, laterStart] = GAMES[room.game].hasMatches
    ? ['Start match', midMatch ? 'Deal next round' : 'Start new match']
    : ['Start round', 'Deal next round'];
  const startLabel = table ? laterStart : firstStart;
  const link = location.origin + '/r/' + room.code;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access needs HTTPS or localhost.
      prompt('Copy this link', link);
    }
  }

  return (
    <section className="room-panel" aria-label="Room">
      <div className="invite">
        <p>Room code <strong>{room.code}</strong></p>
        <button onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy invite link'}</button>
      </div>
      <ul>
        {room.players.map((p) => (
          <li key={p.id}>
            <span>{p.name}{p.id === you && ' (you)'}</span>
            <span>
              {p.id === hostId ? 'Host' : !midMatch && (p.ready ? 'Ready' : 'Not ready')}
              {midMatch && !isInPlay(table, p.id) && (p.id === hostId ? ', watching' : 'Watching')}
            </span>
          </li>
        ))}
        {Array.from({ length: GAMES[room.game].seats - room.players.length }, (_, i) => <li key={i} className="empty">Empty seat</li>)}
      </ul>
      {you === hostId ? (
        <>
          <button className="primary" disabled={room.startBlocked !== null} onClick={() => void run('start')}>{startLabel}</button>
          {room.startBlocked && <p>{room.startBlocked}</p>}
        </>
      ) : midMatch || me.ready ? (
        <>
          <p>{room.startBlocked ?? (room.msLeft === null ? `Waiting for ${hostName} to deal.` : `${hostName} can deal sooner.`)}</p>
          {!midMatch && <button onClick={() => void run('ready', false)}>I’m not ready</button>}
        </>
      ) : (
        <button className="primary" onClick={() => void run('ready', true)}>I’m ready</button>
      )}
    </section>
  );
}

export function Seat({ name, turn, dim, children }: { name: string; turn: boolean; dim?: boolean; children: ReactNode }) {
  return (
    <li className={(turn ? 'turn' : '') + (dim ? ' dim' : '')} aria-current={turn}>
      <b>{name}</b>
      {children}
    </li>
  );
}
