import { useCallback, useEffect, useState } from 'react';
import type { RoomView } from '@cards/engine';
import { Landing } from './Landing';
import { Room } from './Room';
import { Shell } from './Shell';
import { send, socket } from './socket';
import type { LiveRoom } from './Table';

const codeInUrl = () => /^\/r\/(\w+)/.exec(location.pathname)?.[1];
const setPath = (path: string) => history.replaceState(null, '', path + location.search);

export function App() {
  const [name, setName] = useState('');
  const [connected, setConnected] = useState(true);
  /** undefined until the server has said whether we have a seat. */
  const [room, setRoom] = useState<LiveRoom | null>();
  const [error, setError] = useState<string | null>(null);
  /** Why the host's change took our seat. It stays on the landing page, because the player may not be looking. */
  const [removal, setRemoval] = useState<string | null>(null);

  const run = useCallback(async (event: string, payload?: unknown) => {
    const problem = await send(event, payload);
    setError(problem);
    return problem;
  }, []);

  useEffect(() => {
    // Only the first answer on a connection may use the link. Later ones follow a Leave, maybe in another tab.
    let fresh = false;
    const onIdentity = (me: { name: string }) => {
      fresh = true;
      setName(me.name);
      setConnected(true);
    };
    const onRoom = async (view: RoomView | null) => {
      const code = fresh ? codeInUrl() : undefined;
      fresh = false;
      if (view) {
        if (code && code.toUpperCase() !== view.code) setError(`You still have a seat in room ${view.code}. Leave it, then open the invite link again.`);
        setPath('/r/' + view.code);
        setRemoval(null);
        const receivedAt = Date.now();
        setRoom({ ...view, receivedAt, deadline: view.msLeft === null ? null : receivedAt + view.msLeft });
        return;
      }
      if (code && (await run('join', code)) === null) return;
      setPath('/');
      setRoom(null);
    };
    // An empty room follows. Clear the link first, or the app would rejoin.
    const onRemoved = ({ code, reason }: { code: string; reason: string }, ack: () => void) => {
      ack();
      const link = codeInUrl();
      if (link && link.toUpperCase() !== code) return;
      setPath('/');
      setRemoval(reason);
    };
    const onDisconnect = () => setConnected(false);
    socket.on('identity', onIdentity).on('room', onRoom).on('removed', onRemoved).on('disconnect', onDisconnect).connect();
    return () => {
      socket.off('identity', onIdentity).off('room', onRoom).off('removed', onRemoved).off('disconnect', onDisconnect);
    };
  }, [run]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(timer);
  }, [error]);

  const leave = () => {
    const table = room?.table;
    const underWay = table && (table.playing || ('matchActive' in table && table.matchActive));
    // Spectators, eliminated players and those who have finished their hand have nothing left to lose.
    if (underWay && table.seats.some((s) => s.id === room.you && !s.out)) {
      if (!confirm('Leave now? You lose your seat and this counts as a loss.')) return;
    }
    // Clear the link first, or the app would rejoin the room straight away.
    setPath('/');
    void run('leave');
  };

  return (
    <>
      {!connected && <p className="offline" role="status">Connection lost. Reconnecting…</p>}
      {room === undefined && <p className="loading">Connecting…</p>}
      {room === null && <Shell name={name}><Landing run={run} removal={removal} /></Shell>}
      {room && <Room room={room} run={run} leave={leave} />}
      <p className="toast" role="alert" hidden={!error}>{error}</p>
    </>
  );
}

export type Run = (event: string, payload?: unknown) => Promise<string | null>;
