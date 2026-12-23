import { useRef, useState, type ReactNode } from 'react';
import { GAMES, playersOver, type BlackjackResult, type Card, type RoomView, type Settings } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
import { Blackjack, noteOf } from './Blackjack';
import { Cards } from './Card';
import { LateArrivals } from './LateArrivals';
import { Poker } from './Poker';
import { Rules } from './Rules';
import { SettingsFields } from './SettingsFields';
import { settingsText } from './settingsText';
import { NextRound, type LiveRoom } from './Table';
import { TienLen } from './TienLen';
import { useTurnSignal } from './turnSignal';

export interface TableProps<View> {
  room: LiveRoom;
  table: View;
  nameOf: (id: string) => string;
  turnText: string;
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
  const endMatch = () => {
    const alone = table?.game === 'blackjack' && table.seats.length === 1;
    if (confirm('End the match now? Open bets are returned' + (alone ? '.' : ', and the player with the most chips wins.'))) void run('endMatch');
  };
  const bar = (
    <>
      <button onClick={leave}>Leave</button>
      <button onClick={() => rules.current?.showModal()}>Rules</button>
      <button aria-label="Mute sound" aria-pressed={muted} title={muted ? 'Sound is off' : 'Sound is on'} onClick={toggleMuted}>{muted ? '🔇' : '🔊'}</button>
      {table?.game === 'blackjack' && table.matchActive && you === room.hostId && <button onClick={endMatch}>End match</button>}
    </>
  );
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Player who left';
  const props = {
    room,
    nameOf,
    turnText: table?.turn === you ? 'Your turn' : nameOf(table?.turn ?? '') + '’s turn',
    act: (action: unknown) => run('act', action),
    bar,
  };
  const nextRound = room.deadline !== null && <NextRound deadline={room.deadline} deal={you === room.hostId ? () => void run('start') : null} />;

  return (
    <main className="room" aria-label={GAMES[room.game].name}>
      {room.requests.length > 0 && <LateArrivals room={room} nameOf={nameOf} run={run} />}
      {table?.game === 'tienlen' && table.playing ? <TienLen {...props} table={table} /> : table?.game === 'poker' && table.matchActive ? (
        <Poker {...props} table={table} nextRound={nextRound} />
      ) : table?.game === 'blackjack' && table.matchActive ? (
        <Blackjack {...props} table={table} nextRound={nextRound} />
      ) : (
        <>
          <div className="felt"><RoomPanel room={room} run={run} nameOf={nameOf} /></div>
          <footer className="dock">
            {bar}
            {room.deadline !== null && <div className="moves"><NextRound deadline={room.deadline} deal={null} /></div>}
          </footer>
        </>
      )}
      <dialog ref={rules} aria-label="Rules">
        <p>{settingsText(room.settings)}</p>
        <Rules game={room.game} />
        <form method="dialog"><button className="primary">Close rules</button></form>
      </dialog>
    </main>
  );
}

const signed = (n: number) => (n > 0 ? '+' + n : String(n));

interface CardLineProps {
  label: string;
  cards: (Card | null)[];
  text?: string;
}

interface Row {
  id: string;
  place?: number;
  delta?: number;
  about?: string;
  line?: CardLineProps;
}

function blackjackTitle(result: BlackjackResult, nameOf: (id: string) => string) {
  switch (result.kind) {
    case 'player': return nameOf(result.winner) + ' wins the match';
    case 'dealer': return 'The dealer wins the match';
    case 'draw': return 'The match is a draw';
    case 'none': return 'The match ends without a winner';
  }
}

/** What the panel shows of the round that just ended: a title, the cards everyone shared, and a row per seat. */
function lastRound(table: RoomView['table'], nameOf: (id: string) => string): { title?: string; note?: string; shared?: CardLineProps; rows: Row[] } {
  if (table?.game === 'tienlen' && table.results) {
    return {
      title: `${nameOf(table.results[0].id)} wins round ${table.round}`,
      rows: table.results.map(({ id, place, delta, note, cards }) => ({
        id, place, delta, about: [id in table.points && table.points[id] + ' points', note].filter(Boolean).join(', '), line: { label: 'Cards left', cards },
      })),
    };
  }
  if (table?.game === 'blackjack' && table.final) {
    const { dealer, dealerTotal, final } = table;
    return {
      title: blackjackTitle(final, nameOf),
      note: final.endedByHost ? 'The host ended the match.' : undefined,
      shared: { label: 'Dealer', cards: dealer, text: dealerTotal === null ? '' : dealerTotal + (dealerTotal > 21 ? ', bust' : '') },
      rows: table.seats.map((s) => ({ id: s.id, about: s.chips + ' chips', line: { label: 'Hand', cards: s.cards, text: noteOf(s) } })),
    };
  }
  if (table?.game === 'poker' && table.final) {
    // Only a showdown names the hands. Without one, your own cards are still here, but nobody showed them.
    const showdown = table.results?.some((r) => r.hand);
    return {
      title: nameOf(table.final.winner) + ' wins the match',
      shared: { label: 'Table cards', cards: table.board },
      rows: table.seats.map((s) => {
        const win = table.results?.find((r) => r.id === s.id);
        return {
          id: s.id,
          line: {
            label: 'Hand',
            cards: showdown && !s.folded ? s.cards ?? [] : [],
            text: win && `Won ${win.won}` + (win.hand && ' with: ' + win.hand.toLowerCase()),
          },
        };
      }),
    };
  }
  return { rows: [] };
}

function CardLine({ label, cards, text }: CardLineProps) {
  if (cards.length === 0 && !text) return null;
  return <span className="held" role="group" aria-label={label}>{cards.length > 0 && <Cards cards={cards} />}{text}</span>;
}

function RoomPanel({ room, run, nameOf }: { room: RoomView; run: Run; nameOf: (id: string) => string }) {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const { table, you, hostId } = room;
  const { name, hasMatches } = GAMES[room.game];
  const { maxPlayers } = room.settings;
  const me = room.players.find((p) => p.id === you)!;
  const hostName = room.players.find((p) => p.id === hostId)?.name;
  const [firstStart, laterStart] = hasMatches ? ['Start match', 'Start new match'] : ['Start round', 'Deal next round'];
  const startLabel = table ? laterStart : firstStart;
  const { title = name + ' room', note, shared, rows: seated } = lastRound(table, nameOf);
  // A result can include players who left, and miss players who came during the round.
  const rows: Row[] = [
    ...seated.filter((row) => row.place || row.line?.cards.length || room.players.some((p) => p.id === row.id)),
    ...room.players.filter((p) => !seated.some((row) => row.id === p.id)),
  ];
  const link = location.origin + '/r/' + room.code;
  const hint = room.startBlocked
    ?? (you === hostId ? 'Everyone is ready.' : room.msLeft === null ? `Waiting for ${hostName} to deal.` : `${hostName} can deal sooner.`);

  function changeSettings(settings: Settings) {
    const leaving = playersOver(room.players, hostId, settings.maxPlayers);
    // Cancelling needs nothing more: React puts the select back to the room's value.
    if (leaving.length && !confirm(`Lower the maximum to ${settings.maxPlayers}? This removes ${leaving.map((p) => p.name).join(', ')} from the room.`)) return;
    void run('settings', { ...settings, removed: leaving.map((p) => p.id) });
  }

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
      <header><h1>{title}{note && <small>{note}</small>}{you !== hostId && <small>{settingsText(room.settings)}</small>}</h1><span>{room.players.length} of {maxPlayers}</span></header>
      {you === hostId && (
        <div className="settings">
          <SettingsFields game={room.game} settings={room.settings} onChange={changeSettings} />
        </div>
      )}
      <ul>
        {shared && shared.cards.length > 0 && <li><b>{shared.label}</b><CardLine {...shared} /></li>}
        {rows.map(({ id, place, delta, about, line }) => {
          const p = room.players.find((player) => player.id === id);
          return (
            <li key={id}>
              {place && <b role="img" aria-label={'Place ' + place}>{place}</b>}
              <Avatar name={nameOf(id)} />
              <span className="who">
                <b>{nameOf(id)}</b>
                <small>{[id === you && 'You', p && !p.connected && 'Reconnecting', about].filter(Boolean).join(', ')}</small>
              </span>
              <span className="end">
                {delta !== undefined && <b className="delta">{signed(delta)}</b>}
                {p && (id === hostId ? <span className="host">★ Host</span> : <span className={p.ready ? '' : 'unready'}>{p.ready ? '✓ Ready' : 'Not ready'}</span>)}
              </span>
              {line && <CardLine {...line} />}
            </li>
          );
        })}
        {Array.from({ length: maxPlayers - room.players.length }, (_, i) => <li key={i} className="empty"><span className="avatar" />Empty seat</li>)}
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
        <p aria-live="polite">{hint}</p>
      </footer>
    </section>
  );
}
