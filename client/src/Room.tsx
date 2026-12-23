import { useRef, useState, type ReactNode } from 'react';
import { DEAL_SECONDS, GAMES, TURN_SECONDS, type RoomView, type TableView } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
import { Blackjack } from './Blackjack';
import { CardRow } from './Card';
import { Poker } from './Poker';
import { Rules } from './Rules';
import { isInPlay, NextRound, useSecondsLeft, type LiveRoom } from './Table';
import { TienLen } from './TienLen';
import { useTurnSignal } from './turnSignal';

export interface TableProps<View> {
  table: View;
  you: string;
  nameOf: (id: string) => string;
  act: (action: unknown) => Promise<string | null>;
}

export function Room({ room, run, leave }: { room: LiveRoom; run: Run; leave: () => void }) {
  const { table, you } = room;
  const rules = useRef<HTMLDialogElement>(null);
  const { muted, toggleMuted } = useTurnSignal(table, you);
  const props = {
    you,
    nameOf: (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Player who left',
    act: (action: unknown) => run('act', action),
  };
  const waiting = table?.game === 'blackjack' && table.matchActive && !isInPlay(table, you);
  const bar = (
    <>
      <button onClick={leave}>Leave</button>
      <button onClick={() => rules.current?.showModal()}>Rules</button>
      <button aria-label="Mute sound" aria-pressed={muted} title={muted ? 'Sound is off' : 'Sound is on'} onClick={toggleMuted}>{muted ? '🔇' : '🔊'}</button>
    </>
  );
  const nextRound = room.deadline !== null && <NextRound deadline={room.deadline} deal={you === room.hostId ? () => void run('start') : null} />;

  return (
    <main className="room" aria-label={GAMES[room.game].name}>
      {table?.game === 'tienlen' && table.playing ? <TienLen {...props} room={room} table={table} bar={bar} /> : table?.game === 'poker' && table.matchActive ? (
        <Poker {...props} room={room} table={table} bar={bar} nextRound={nextRound} />
      ) : (
        <>
          <div className={'felt' + (table?.game === 'blackjack' ? '' : ' waiting')}>
            {waiting && <p className="note">You are watching. You join when this match ends.</p>}
            {table?.playing && <WhoIsHere room={room} table={table} />}
            {table?.playing && room.players.some((p) => !p.connected) && (
              <p className="note">Reconnecting: {room.players.filter((p) => !p.connected).map((p) => p.name).join(', ')}</p>
            )}
            {table?.game === 'blackjack' && <Blackjack {...props} table={table} />}
            {!table?.playing && <RoomPanel room={room} run={run} nameOf={props.nameOf} />}
          </div>
          <footer className="dock">
            {bar}
            {room.deadline !== null && (
              table?.playing
                ? <Clock deadline={room.deadline} total={TURN_SECONDS} />
                : <Clock deadline={room.deadline} total={DEAL_SECONDS} label="Next round in " />
            )}
          </footer>
        </>
      )}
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
  const seconds = useSecondsLeft(deadline, total);
  return (
    <div className="clock" role="timer">
      <span style={{ width: (seconds / total) * 100 + '%' }} />
      <b>{label ? label + Math.ceil(seconds) : Math.ceil(seconds) + ' seconds'}</b>
    </div>
  );
}

const signed = (n: number) => (n > 0 ? '+' + n : String(n));

function RoomPanel({ room, run, nameOf }: { room: RoomView; run: Run; nameOf: (id: string) => string }) {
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
  const results = table?.game === 'tienlen' ? table.results : null;
  const points = table?.game === 'tienlen' ? table.points : {};
  const poker = table?.game === 'poker' ? table : null;
  // A result can include players who left, and miss players who came during the round.
  const rows = [...(results ?? []).map((r) => r.id), ...room.players.map((p) => p.id).filter((id) => !results?.some((r) => r.id === id))];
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
      <header><h1>{results ? `${nameOf(results[0].id)} wins round ${table!.round}` : poker?.final ? nameOf(poker.final.winner) + ' wins the match' : name + ' room'}</h1><span>{room.players.length} of {seats}</span></header>
      <ul>
        {rows.map((id) => {
          const p = room.players.find((player) => player.id === id);
          const result = results?.find((r) => r.id === id);
          const win = poker?.results?.find((r) => r.id === id);
          return (
            <li key={id}>
              {result && <b role="img" aria-label={'Place ' + result.place}>{result.place}</b>}
              <Avatar name={nameOf(id)} />
              <span className="who">
                <b>{nameOf(id)}</b>
                <small>
                  {[id === you && 'You', p && !p.connected && 'Reconnecting', midMatch && !isInPlay(table, id) && 'Watching', id in points && points[id] + ' points', result?.note, win && `Won ${win.won}` + (win.hand && ' with: ' + win.hand.toLowerCase())].filter(Boolean).join(', ')}
                </small>
              </span>
              <span className="end">
                {result && <b className="delta">{signed(result.delta)}</b>}
                {p && (id === hostId ? <span className="host">★ Host</span> : !midMatch && <span className={p.ready ? '' : 'unready'}>{p.ready ? '✓ Ready' : 'Not ready'}</span>)}
              </span>
              {result && result.cards.length > 0 && <span className="held" role="group" aria-label="Cards left"><CardRow cards={result.cards} /></span>}
              {win?.hand && <span className="held" role="group" aria-label="Winning cards"><CardRow cards={[...poker!.seats.find((s) => s.id === id)!.cards!, ...poker!.board]} /></span>}
            </li>
          );
        })}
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
