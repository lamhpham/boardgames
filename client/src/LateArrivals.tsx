import type { CSSProperties } from 'react';
import { REQUEST_SECONDS } from '@cards/engine';
import type { Run } from './App';
import { Avatar } from './Avatar';
import { useSecondsLeft, type LiveRoom } from './Table';

/** The host's notification: one line for each person who waits to be let into the match. */
export function LateArrivals({ room, nameOf, run }: { room: LiveRoom; nameOf: (id: string) => string; run: Run }) {
  return (
    <ul className="requests" aria-label="Late arrivals">
      {room.openRequests.map(({ id, msLeft }) => (
        <li key={id}>
          <Avatar name={nameOf(id)} />
          {/* A new host can be the one who is waiting. */}
          <p role="alert">{id === room.you ? 'You want to play' : nameOf(id) + ' wants to play'}</p>
          <button className="primary" aria-label={'Accept ' + nameOf(id)} onClick={() => void run('answer', { id, accept: true })}>Accept</button>
          <button aria-label={'Refuse ' + nameOf(id)} onClick={() => void run('answer', { id, accept: false })}>Refuse</button>
          <TimeBar deadline={room.receivedAt + msLeft} />
        </li>
      ))}
    </ul>
  );
}

function TimeBar({ deadline }: { deadline: number }) {
  const left = useSecondsLeft(deadline, REQUEST_SECONDS) / REQUEST_SECONDS;
  return <span className="left" aria-hidden style={{ '--left': left } as CSSProperties} />;
}
