import { useRef, useState, type ReactNode } from 'react';
import { DEAL_SECONDS, GAMES, isForTwo, playersOver, type BlackjackResult, type Card, type RoomView, type Settings } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
import { Battleship } from './Battleship';
import { Blackjack, noteOf } from './Blackjack';
import { Cards } from './Card';
import { Confirm, type Question } from './Confirm';
import { LateArrivals } from './LateArrivals';
import { Poker } from './Poker';
import { ResultPanel } from './ResultPanel';
import { Rules } from './Rules';
import { FirstField, SettingsFields } from './SettingsFields';
import { firstText, settingsText } from './settingsText';
import { useShotEffects } from './shotEffects';
import { NextRound, TimeLeft, type LiveRoom } from './Table';
import { TicTacToe } from './TicTacToe';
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

/** For two, the table looks the same before the first round, so it can be missing. It is for someone who was not in the last round, too. */
export interface DuelProps<View> extends Omit<MatchProps<View | null>, 'turnText'> {
  /** Of everyone in the Room, also when the table is missing. */
  points: Record<string, number>;
  /** Lies on top of the board while nobody plays, or null. */
  panel: ReactNode;
}

type Asking = 'leave' | 'giveUp' | 'endMatch' | { maxPlayers: number };

export function Room({ room, run, leave }: { room: LiveRoom; run: Run; leave: () => void }) {
  const { you, hostId } = room;
  const { table: latest, fresh } = useShotEffects(room);
  const forTwo = isForTwo(room.game);
  // A new second player must not take the last round for their own.
  const table = forTwo && !latest?.seats.some((s) => s.id === you) ? null : latest;
  const [asking, setAsking] = useState<Asking | null>(null);
  const [changing, setChanging] = useState(false);
  /** What a player opened after this round, or null for the board. */
  const [chosen, setChosen] = useState<{ round: number; panel: 'room' | null } | null>(null);
  const rules = useRef<HTMLDialogElement>(null);
  const { muted, toggleMuted } = useTurnSignal(table, you);
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Player who left';
  const underWay = table !== null && (table.playing || ('matchActive' in table && table.matchActive));
  // Spectators, eliminated players and those who have finished their hand have nothing left to lose.
  const canLose = underWay && table.seats.some((s) => s.id === you && !('out' in s && s.out));
  const canGiveUp = canLose && forTwo;
  const canEnd = table?.game === 'blackjack' && table.matchActive && you === hostId;

  async function sendSettings(settings: Settings) {
    setChanging(true);
    // The server sends the new view before its answer, so the next change starts from the new values.
    await run('settings', { ...settings, removed: playersOver(room.players, hostId, settings.maxPlayers).map((p) => p.id) });
    setChanging(false);
  }

  function changeSettings(settings: Settings) {
    if (changing) return;
    // Cancelling needs nothing more: React puts the select back to the room's value.
    if (playersOver(room.players, hostId, settings.maxPlayers).length) setAsking({ maxPlayers: settings.maxPlayers });
    else void sendSettings(settings);
  }

  /** Made from the current view, so an open question never shows old facts. null once it no longer applies. */
  function questionFor(what: Asking): Question | null {
    if (what === 'leave') return canLose ? { text: 'Leave now? You lose your seat and this counts as a loss.', yes: 'Leave', onYes: leave } : null;
    if (what === 'giveUp') {
      // The table can still show the last explosion of a round that is already over.
      if (!canGiveUp || !room.table?.playing) return null;
      const other = room.players.find((p) => p.id !== you)!;
      return { text: `Give up this round? ${other.name} gets the point.`, yes: 'Give up', onYes: () => void run('act', { type: 'giveUp' }) };
    }
    if (what === 'endMatch') {
      if (!canEnd) return null;
      return {
        text: 'End the match now? Open bets are returned' + (table.solo ? '.' : ', and the player with the most chips wins.'),
        yes: 'End match',
        onYes: () => void run('endMatch'),
      };
    }
    const { maxPlayers } = what;
    const leaving = playersOver(room.players, hostId, maxPlayers);
    if (underWay || you !== hostId || !leaving.length) return null;
    return {
      text: `Lower the maximum to ${maxPlayers}? This removes ${leaving.map((p) => p.name).join(', ')} from the room.`,
      yes: 'Lower it',
      onYes: () => void sendSettings({ ...room.settings, maxPlayers }),
    };
  }
  const question = asking && questionFor(asking);
  // Forgotten, or it would come back in the next match.
  if (asking && !question) setAsking(null);

  /** What lies on top of the board. Between two rounds, a player can close it to look at the board. */
  let open: 'room' | 'result' | null = table?.playing ? null : 'room';
  const canClose = forTwo && table !== null && !table.playing;
  if (canClose) {
    if (chosen?.round === table.round) open = chosen.panel;
    else if (table.game === 'battleship') open = 'result';
    // For Tic-tac-toe the result is above the board, so only what keeps the next round from starting may cover it.
    else if (!room.startBlocked) open = null;
  }
  const choose = (panel: 'room' | null) => table && setChosen({ round: table.round, panel });

  const bar = (
    <>
      <button onClick={() => (canLose ? setAsking('leave') : leave())}>Leave</button>
      <button onClick={() => rules.current?.showModal()}>Rules</button>
      <button aria-label="Mute sound" aria-pressed={muted} title={muted ? 'Sound is off' : 'Sound is on'} onClick={toggleMuted}>{muted ? '🔇' : '🔊'}</button>
      {canGiveUp && <button onClick={() => setAsking('giveUp')}>Give up</button>}
      {canClose && <button aria-expanded={open === 'room'} onClick={() => choose(open === 'room' ? null : 'room')}>Room</button>}
      {canEnd && <button onClick={() => setAsking('endMatch')}>End match</button>}
    </>
  );
  // Also inside each open dialog, because everything outside one is out of reach.
  const lateArrivals = room.openRequests.length > 0 && <LateArrivals room={room} nameOf={nameOf} run={run} />;
  const props = {
    room,
    nameOf,
    turnText: table?.turn === you ? 'Your turn' : nameOf(table?.turn ?? '') + '’s turn',
    act: (action: unknown) => run('act', action),
    bar,
  };
  const points = latest && 'points' in latest ? latest.points : {};
  const { first } = room.settings;
  const goesFirst = first && (you === hostId
    ? <FirstField settings={room.settings} disabled={changing} onChange={changeSettings} />
    : <span className="goes-first">Who goes first: <b>{firstText(first, false)}</b></span>);
  const { deadline, startBlocked } = room;
  const start = you === hostId && !startBlocked ? () => void run('start') : null;
  const blocked = startBlocked && <span className="next" role="status">{startBlocked}</span>;
  /** The bar between rounds. An open panel for two has these choices itself. */
  let nextRound: ReactNode = deadline !== null && <NextRound deadline={deadline} deal={forTwo ? null : start} />;
  if (open === 'result') nextRound = null;
  else if (forTwo && !open) nextRound = <>{goesFirst}{blocked || (deadline !== null && <NextRound deadline={deadline} deal={start} label="Start now" />)}</>;
  const panel = open === 'result' && table?.game === 'battleship' ? (
    <ResultPanel
      table={table}
      you={you}
      nameOf={nameOf}
      goesFirst={goesFirst}
      next={blocked || (deadline !== null && (start
        ? <button className="primary" onClick={start}>Next round <TimeLeft deadline={deadline} total={DEAL_SECONDS} /></button>
        : <NextRound deadline={deadline} deal={null} />))}
      onClose={() => choose(null)}
    />
  ) : <RoomPanel room={room} run={run} nameOf={nameOf} changing={changing} changeSettings={changeSettings} />;

  return (
    <main className="room" aria-label={GAMES[room.game].name}>
      {lateArrivals}
      {room.game === 'tictactoe' ? (
        <TicTacToe {...props} points={points} table={table?.game === 'tictactoe' ? table : null} panel={open && panel} nextRound={nextRound} />
      ) : room.game === 'battleship' ? (
        <Battleship {...props} points={points} fresh={fresh} table={table?.game === 'battleship' ? table : null} panel={open && panel} nextRound={nextRound} />
      ) : table?.game === 'tienlen' && table.playing ? <TienLen {...props} table={table} /> : table?.game === 'poker' && table.matchActive ? (
        <Poker {...props} table={table} nextRound={nextRound} />
      ) : table?.game === 'blackjack' && table.matchActive ? (
        <Blackjack {...props} table={table} nextRound={nextRound} />
      ) : (
        <>
          <div className="felt">{panel}</div>
          <footer className="dock">
            {bar}
            {room.deadline !== null && <div className="moves"><NextRound deadline={room.deadline} deal={null} /></div>}
          </footer>
        </>
      )}
      <dialog ref={rules} aria-label="Rules">
        <p>{settingsText(room)}</p>
        <Rules game={room.game} />
        <form method="dialog"><button className="primary">Close rules</button></form>
        {lateArrivals}
      </dialog>
      {question && <Confirm {...question} onClose={() => setAsking(null)}>{lateArrivals}</Confirm>}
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

interface RoomPanelProps {
  room: RoomView;
  run: Run;
  nameOf: (id: string) => string;
  changing: boolean;
  changeSettings: (settings: Settings) => void;
}

function RoomPanel({ room, run, nameOf, changing, changeSettings }: RoomPanelProps) {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const { table, you, hostId } = room;
  const { name, hasMatches } = GAMES[room.game];
  const forTwo = isForTwo(room.game);
  const deal = forTwo ? 'start' : 'deal';
  const { maxPlayers } = room.settings;
  const me = room.players.find((p) => p.id === you)!;
  const hostName = room.players.find((p) => p.id === hostId)?.name;
  const [firstStart, laterStart] = hasMatches ? ['Start match', 'Start new match'] : ['Start round', forTwo ? 'Start next round' : 'Deal next round'];
  const startLabel = table ? laterStart : firstStart;
  const { title = name + ' room', note, shared, rows: seated } = lastRound(table, nameOf);
  // A result can include players who left, and miss players who came during the round.
  const rows: Row[] = [
    ...seated.filter((row) => row.place || row.line?.cards.length || room.players.some((p) => p.id === row.id)),
    ...room.players.filter((p) => !seated.some((row) => row.id === p.id)),
  ];
  const link = location.origin + '/r/' + room.code;
  const hint = room.startBlocked
    ?? (you === hostId ? 'Everyone is ready.' : room.msLeft === null ? `Waiting for ${hostName} to ${deal}.` : `${hostName} can ${deal} sooner.`);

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
      <header><h1>{title}{note && <small>{note}</small>}{you !== hostId && <small>{settingsText(room)}</small>}</h1><span>{room.players.length} of {maxPlayers}</span></header>
      {you === hostId && (
        <div className="settings">
          <SettingsFields game={room.game} settings={room.settings} disabled={changing} onChange={changeSettings} />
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
