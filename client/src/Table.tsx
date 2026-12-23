import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DEAL_SECONDS, seatsAfter, type Card, type CardTableView, type RoomView } from '@cards/engine';
import { Avatar } from './Avatar';
import { Cards } from './Card';
import { Chips } from './Chips';

/** Times left count from receivedAt, on this device's clock. Every new connection has another name. */
export type LiveRoom = RoomView & { deadline: number | null; receivedAt: number; connection: string | undefined };

export interface SeatInfo {
  id: string;
  info: string;
  note: string;
  /** How many cards the seat holds face down. */
  cards: number;
  /** Cards beside another player's name, null when face down. */
  open?: (Card | null)[];
  /** Drawn beside your own seat only. */
  chips?: number;
  bet?: number;
  dealer?: boolean;
  active: boolean;
  dim: boolean;
}

// In Tien Len, "out" also covers players who finished the round, and they did play.
export const isInPlay = (table: CardTableView, id: string) => table.seats.some((s) => s.id === id && !('left' in s ? s.left : s.out));

const REQUEST_TEXT = {
  open: 'Waiting for the host to let you play.',
  accepted: 'The host let you in. You play from the next round.',
  refused: 'The host did not let you in. To ask again, leave and join once more.',
};

export function useSecondsLeft(deadline: number, total: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return Math.min(total, Math.max(0, (deadline - now) / 1000));
}

/** You sit at the bottom. A Spectator sees the first seat there, so that six seats fit. */
const bottomSeat = (ids: string[], you: string) => (ids.includes(you) ? you : ids[0]);

/** The others follow the bottom seat in playing order, from right to left over the top. */
export function seatSpot(ids: string[], you: string, id: string): CSSProperties {
  const bottom = bottomSeat(ids, you);
  const others = seatsAfter(ids, bottom).filter((other) => other !== bottom);
  const angle = others.length === 1 ? Math.PI / 2 : (Math.PI * others.indexOf(id)) / (others.length - 1);
  // x: 1 is right, -1 is left. y: 1 is the top of the oval, 0 its middle.
  const spot = id === bottom ? { x: 0, y: -1 } : { x: Math.cos(angle), y: Math.sin(angle) };
  return { '--x': spot.x, '--y': spot.y } as CSSProperties;
}

interface Props {
  room: LiveRoom;
  table: CardTableView;
  seats: SeatInfo[];
  nameOf: (id: string) => string;
  /** One line about what happens now. */
  status: string;
  middle: ReactNode;
  hand: ReactNode;
  /** Buttons that are always in the bar. */
  bar: ReactNode;
  moves: ReactNode;
}

export function Table({ room, table, seats, nameOf, status, middle, hand, bar, moves }: Props) {
  const { you, hostId } = room;
  const ids = seats.map((s) => s.id);
  const bottom = bottomSeat(ids, you);
  const watching = room.players.filter((p) => !isInPlay(table, p.id));
  const me = watching.find((p) => p.id === you);
  const span = table.game === 'tienlen' ? 'round' : 'match';
  const nextPlay = me && (me.ready || you === hostId ? `You play in the next ${span}.` : `To play in the next ${span}, press “I’m ready” when this one ends.`);
  return (
    <>
      <div className={'felt table' + (seats.some((s) => s.bet !== undefined) ? ' staked' : '')}>
        <div className="ring">
          <div className="oval" />
          <ul>
            {seatsAfter(ids, bottom).map((id) => (
              <Seat
                key={id}
                seat={seats.find((s) => s.id === id)!}
                name={id === you ? 'You' : nameOf(id)}
                picture={nameOf(id)}
                mine={id === you}
                bottom={id === bottom}
                host={id === hostId}
                away={room.players.some((p) => p.id === id && !p.connected)}
                spot={seatSpot(ids, you, id)}
                deadline={room.deadline}
                responseSeconds={room.settings.responseSeconds}
              />
            ))}
          </ul>
          <div className="middle" aria-live="polite">{middle}</div>
        </div>
        {watching.length > 0 && (
          <p className="watching">
            Watching: {watching.map((p) => {
              const marks = [p.id === hostId && 'Host', !p.connected && 'reconnecting'].filter(Boolean).join(', ');
              return (p.id === you ? 'you' : p.name) + (marks && ` (${marks})`);
            }).join(', ')}.
            {me && <span role="status"> {room.myRequest && REQUEST_TEXT[room.myRequest]} {(!room.myRequest || room.myRequest === 'refused') && nextPlay}</span>}
          </p>
        )}
        <p className="status" aria-live="polite">{status}</p>
        {hand}
      </div>
      <footer className="dock">{bar}<div className="moves">{moves}</div></footer>
    </>
  );
}

interface SeatProps {
  seat: SeatInfo;
  name: string;
  picture: string;
  mine: boolean;
  bottom: boolean;
  host: boolean;
  away: boolean;
  spot: CSSProperties;
  deadline: number | null;
  responseSeconds: number | null;
}

function Seat({ seat, name, picture, mine, bottom, host, away, spot, deadline, responseSeconds }: SeatProps) {
  const note = [seat.note, away && 'Reconnecting'].filter(Boolean).join(', ');
  return (
    <li className={'seat' + (bottom ? ' own' : '') + (seat.active ? ' active' : '') + (seat.dim ? ' dim' : '')} style={spot} aria-current={seat.active}>
      {!mine && seat.cards > 0 && <span className="backs" aria-hidden><Cards cards={Array<null>(seat.cards).fill(null)} /></span>}
      <div className="plate">
        <Avatar name={picture} />
        <span className="who"><b>{name}</b><small>{seat.info}</small>{note && <small className="state">{note}</small>}</span>
        {!mine && seat.open && seat.open.length > 0 && <span className="open"><Cards cards={seat.open} /></span>}
        {host && <span className="star" role="img" aria-label="Host" title="Host">★</span>}
        {seat.cards > 0 && <span className="count" role="img" aria-label={seat.cards + (seat.cards === 1 ? ' card left' : ' cards left')}>{seat.cards}</span>}
        {seat.dealer && <span className="dealer" role="img" aria-label="Dealer button" title="Dealer button">D</span>}
        {seat.active && deadline !== null && responseSeconds !== null && <TimeLeft deadline={deadline} total={responseSeconds} />}
        {mine && !!seat.chips && <Chips amount={seat.chips} />}
      </div>
      {!!seat.bet && <span className="bet" role="img" aria-label={'Bet ' + seat.bet}><Chips amount={seat.bet} /><b>{seat.bet}</b></span>}
    </li>
  );
}

export function TimeLeft({ deadline, total }: { deadline: number; total: number }) {
  const seconds = Math.ceil(useSecondsLeft(deadline, total));
  return <b className={'time' + (seconds <= 5 ? ' late' : '')} role="timer" aria-label={seconds + ' seconds left'}>{seconds}</b>;
}

/** The bar between rounds. */
export function NextRound({ deadline, deal, label = 'Deal now' }: { deadline: number; deal: (() => void) | null; label?: string }) {
  const seconds = Math.ceil(useSecondsLeft(deadline, DEAL_SECONDS));
  return (
    <>
      <span className="next" role="timer">Next round in {seconds}</span>
      {deal && <button className="primary" onClick={deal}>{label}</button>}
    </>
  );
}
