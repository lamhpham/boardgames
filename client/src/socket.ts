import { io } from 'socket.io-client';
import { load, save } from './storage';

// "?as=2" gives a tab its own player, so one browser can test several seats.
export const tokenKey = 'player' + (new URLSearchParams(location.search).get('as') ?? '');

// Saved before connecting, so two tabs opened at once are one player.
// Browsers offer randomUUID only on HTTPS or localhost. Elsewhere the server issues the token.
if (!load(tokenKey) && crypto.randomUUID) save(tokenKey, crypto.randomUUID());

// App connects once it is listening, or it could miss the first messages.
export const socket = io({ autoConnect: false, auth: (done) => done({ token: load(tokenKey) }) });
socket.on('identity', ({ token }: { token: string }) => save(tokenKey, token));

/** Resolves to an error message, or null when it worked. */
export async function send(event: string, payload: unknown = null): Promise<string | null> {
  try {
    return await socket.timeout(5000).emitWithAck(event, payload);
  } catch {
    return 'No answer from the server. Check your connection and try again.';
  }
}
