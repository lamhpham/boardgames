import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEAL_SECONDS, GAMES, TURN_SECONDS, type RoomView, type TableView } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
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
    <main className="room" aria-label={GAMES[room.game].name}>
      <div className={'felt' + (table ? '' : ' waiting')}>
        {waitingFor && <p className="note">You are watching. You join when this {waitingFor} ends.</p>}
        {table?.playing && <WhoIsHere room={room} table={table} />}
        {table?.playing && room.players.some((p) => !p.connected) && (
          <p className="note">Reconnecting: {room.players.filter((p) => !p.connected).map((p) => p.name).join(', ')}</p>
        )}
        {table?.game === 'tienlen' && <TienLen {...props} table={table} />}
        {table?.game === 'blackjack' && <Blackjack {...props} table={table} />}
        {table?.game === 'poker' && <Poker {...props} table={table} />}
        {!table?.playing && <RoomPanel room={room} run={run} />}
      </div>
      <footer className="dock">
        <button onClick={leave}>Leave</button>
        <button onClick={() => rules.current?.showModal()}>Rules</button>
        {room.deadline !== null && (
          table?.playing
            ? <Clock deadline={room.deadline} total={TURN_SECONDS} />
            : <Clock deadline={room.deadline} total={DEAL_SECONDS} label="Next round in " />
        )}
      </footer>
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
      <b>{label ? label + Math.ceil(seconds) : Math.ceil(seconds) + ' seconds'}</b>
    </div>
  );
}

function RoomPanel({ room, run }: { room: RoomView; run: Run }) {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const { table, you, hostId } = room;
  const { name, seats, hasMatches } = GAMES[room.game];
  const me = room.players.find((p) => p.id === you)!;
  const hostName = room.players.find((p) => p.id === hostId)?.name;
  const midMatch = table !== null && table.game !== 'tienlen' && table.matchActive;
  const [firstStart, laterStart] = hasMatches
    ? ['Start match', midMatch ? 'Deal next round' : 'Start new match']
    : ['Start round', 'Deal next round'];
  const startLabel = table ? laterStart : firstStart;
  const link = location.origin + '/r/' + room.code;
  const hint = room.startBlocked
    ?? (you === hostId ? !midMatch && 'Everyone is ready.' : room.msLeft === null ? `Waiting for ${hostName} to deal.` : `${hostName} can deal sooner.`);

  async function invite() {
    // Desktop browsers can have a share menu too, but there a copied link is quicker.
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        return await navigator.share({ url: link });
      } catch (error) {
        // Closing the share menu is not a failure. Anything else falls back to copying.
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access needs HTTPS or localhost.
      setShowLink(true);
    }
  }

  return (
    <section className="room-panel" aria-label="Room">
      <header><h1>{name} room</h1><span>{room.players.length} of {seats}</span></header>
      <ul>
        {room.players.map((p) => (
          <li key={p.id}>
            <Avatar name={p.name} />
            <span className="who">
              <b>{p.name}</b>
              <small>{[p.id === you && 'You', !p.connected && 'Reconnecting', midMatch && !isInPlay(table, p.id) && 'Watching'].filter(Boolean).join(', ')}</small>
            </span>
            {p.id === hostId ? <span className="host">★ Host</span> : !midMatch && <span className={p.ready ? '' : 'unready'}>{p.ready ? '✓ Ready' : 'Not ready'}</span>}
          </li>
        ))}
        {Array.from({ length: seats - room.players.length }, (_, i) => <li key={i} className="empty"><span className="avatar" />Empty seat</li>)}
      </ul>
      <footer>
        <button className="invite" onClick={() => void invite()}>
          <b>{room.code}</b>
          <small aria-live="polite">{copied ? 'Link copied' : 'Invite friends'}</small>
        </button>
        {you === hostId
          ? <button className="primary" disabled={room.startBlocked !== null} onClick={() => void run('start')}>{startLabel}</button>
          : !midMatch && <button className={me.ready ? '' : 'primary'} onClick={() => void run('ready', !me.ready)}>{me.ready ? 'I’m not ready' : 'I’m ready'}</button>}
        {showLink && <label>Copy this link<input readOnly autoFocus value={link} onFocus={(e) => e.target.select()} /></label>}
        {hint && <p aria-live="polite">{hint}</p>}
      </footer>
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
