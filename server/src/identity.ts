import { createHash, randomUUID } from 'node:crypto';

const MOODS = ['Quick', 'Lucky', 'Sleepy', 'Brave', 'Sly', 'Jolly', 'Calm', 'Bold', 'Shy', 'Merry', 'Swift', 'Witty', 'Proud', 'Gentle', 'Cheeky', 'Clever'];
const ANIMALS = ['Fox', 'Otter', 'Tiger', 'Heron', 'Gecko', 'Buffalo', 'Panda', 'Crane', 'Turtle', 'Rabbit', 'Falcon', 'Squid', 'Badger', 'Koi', 'Rooster', 'Mole'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface Identity {
  /** Secret kept by the browser. It is what lets a player reclaim their seat. */
  token: string;
  /** Public id shown to other players. */
  id: string;
  name: string;
}

/** The id and name come from the token, so the server has nothing to store. */
export function identify(token: unknown): Identity {
  const secret = typeof token === 'string' && UUID.test(token) ? token : randomUUID();
  const hash = createHash('sha256').update(secret).digest();
  const name = MOODS[hash[0] % 16] + ' ' + ANIMALS[hash[1] % 16] + ' ' + (10 + (hash[2] % 90));
  return { token: secret, id: hash.toString('hex', 3, 15), name };
}
