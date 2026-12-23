import { useRef, useState, type ReactNode } from 'react';
import { GAMES, type RoomView } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
import { Blackjack } from './Blackjack';
import { CardRow } from './Card';
import { Poker } from './Poker';
import { Rules } from './Rules';
import { NextRound, type LiveRoom } from './Table';
import { TienLen } from './TienLen';
import { useTurnSignal } from './turnSignal';

export interface TableProps<View> {
  room: LiveRoom;
  table: View;
  you: string;
  nameOf: (id: string) => string;
  act: (action: unknown) => Promise<string | null>;
  bar: ReactNode;
}

export interface MatchProps<View> extends TableProps<View> {
  /** Stands in for the moves between rounds. */
  nextRound: ReactNode;
}

export function Room({ room, run, leave }: { room: LiveRoom; run: Run; leave: () => void }) {
  const { table, you } = room;
  const rules = useRef<HTMLDialogElement>(null);
  const { muted, toggleMuted } = useTurnSignal(table, you);
  const bar = (
    <>
      <button onClick={leave}>Leave</button>
      <button onClick={() => rules.current?.showModal()}>Rules</button>
      <button aria-label="Mute sound" aria-pressed={muted} title={muted ? 'Sound is off' : 'Sound is on'} onClick={toggleMuted}>{muted ? '🔇' : '🔊'}</button>
    </>
  );
  const props = {
    room,
    you,
    nameOf: (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Player who left',
    act: (action: unknown) => run('act', action),
    bar,
  };
  const nextRound = room.deadline !== null && <NextRound deadline={room.deadline} deal={you === room.hostId ? () => void run('start') : null} />;

  return (
    <main className="room" aria-label={GAMES[room.game].name}>
      {table?.game === 'tienlen' && table.playing ? <TienLen {...props} table={table} /> : table?.game === 'poker' && table.matchActive ? (
        <Poker {...props} table={table} nextRound={nextRound} />
      ) : table?.game === 'blackjack' && table.matchActive ? (
        <Blackjack {...props} table={table} nextRound={nextRound} />
      ) : (
        <>
          <div className="felt"><RoomPanel room={room} run={run} nameOf={props.nameOf} /></div>
          <footer className="dock">
            {bar}
            {room.deadline !== null && <div className="moves"><NextRound deadline={room.deadline} deal={null} /></div>}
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

const signed = (n: number) => (n > 0 ? '+' + n : String(n));

function RoomPanel({ room, run, nameOf }: { room: RoomView; run: Run; nameOf: (id: string) => string }) {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const { table, you, hostId } = room;
  const { name, seats, hasMatches } = GAMES[room.game];
  const me = room.players.find((p) => p.id === you)!;
  const hostName = room.players.find((p) => p.id === hostId)?.name;
  const [firstStart, laterStart] = hasMatches ? ['Start match', 'Start new match'] : ['Start round', 'Deal next round'];
  const startLabel = table ? laterStart : firstStart;
  const results = table?.game === 'tienlen' ? table.results : null;
  const points = table?.game === 'tienlen' ? table.points : {};
  const poker = table?.game === 'poker' ? table : null;
  const blackjack = table?.game === 'blackjack' ? table : null;
  const final = poker?.final ?? blackjack?.final;
  // A result can include players who left, and miss players who came during the round.
  const rows = [...(results ?? []).map((r) => r.id), ...room.players.map((p) => p.id).filter((id) => !results?.some((r) => r.id === id))];
  const link = location.origin + '/r/' + room.code;
  const hint = room.startBlocked
    ?? (you === hostId ? 'Everyone is ready.' : room.msLeft === null ? `Waiting for ${hostName} to deal.` : `${hostName} can deal sooner.`);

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
      <header><h1>{results ? `${nameOf(results[0].id)} wins round ${table!.round}` : final ? (final.winner ? nameOf(final.winner) + ' wins the match' : 'The match is a draw') : name + ' room'}</h1><span>{room.players.length} of {seats}</span></header>
      <ul>
        {rows.map((id) => {
          const p = room.players.find((player) => player.id === id);
          const result = results?.find((r) => r.id === id);
          const seat = blackjack?.seats.find((s) => s.id === id);
          const win = poker?.results?.find((r) => r.id === id);
          return (
            <li key={id}>
              {result && <b role="img" aria-label={'Place ' + result.place}>{result.place}</b>}
              <Avatar name={nameOf(id)} />
              <span className="who">
                <b>{nameOf(id)}</b>
                <small>
                  {[id === you && 'You', p && !p.connected && 'Reconnecting', id in points && points[id] + ' points', seat && seat.chips + ' chips', result?.note, win && `Won ${win.won}` + (win.hand && ' with: ' + win.hand.toLowerCase())].filter(Boolean).join(', ')}
                </small>
              </span>
              <span className="end">
                {result && <b className="delta">{signed(result.delta)}</b>}
                {p && (id === hostId ? <span className="host">★ Host</span> : <span className={p.ready ? '' : 'unready'}>{p.ready ? '✓ Ready' : 'Not ready'}</span>)}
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
          : <button className={me.ready ? '' : 'primary'} onClick={() => void run('ready', !me.ready)}>{me.ready ? 'I’m not ready' : 'I’m ready'}</button>}
        {showLink && <label>Copy this link<input readOnly autoFocus value={link} onFocus={(e) => e.target.select()} /></label>}
        {hint && <p aria-live="polite">{hint}</p>}
      </footer>
    </section>
  );
}
