import { useState } from 'react';
import { GAMES, parseCards, type GameId } from '@cards/engine';
import type { Run } from './App';
import { Cards } from './Card';

const INTRO: Record<GameId, { cards: string; text: string }> = {
  tienlen: { cards: '2♠ 2♦ 2♥', text: 'Empty your hand first. Chop the 2s.' },
  blackjack: { cards: 'A♠ K♥', text: 'Beat the dealer, and outlast your friends.' },
  poker: { cards: '10♥ J♥ Q♥ K♥ A♥', text: 'No-limit Texas Hold’em until one player has all the chips.' },
};

export function Home({ name, run }: { name: string; run: Run }) {
  const [code, setCode] = useState('');
  return (
    <main className="home">
      <header>
        <h1>Card Mat</h1>
        <p>Pick a game, send the link, play with your friends. You are <b>{name}</b>.</p>
      </header>
      <form
        className="join"
        onSubmit={(e) => {
          e.preventDefault();
          void run('join', code);
        }}
      >
        <label htmlFor="code">Have a room code?</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} autoComplete="off" required />
        <button>Join room</button>
      </form>
      <ul className="games">
        {(Object.keys(GAMES) as GameId[]).map((id) => (
          <li key={id}>
            <Cards cards={parseCards(INTRO[id].cards)} />
            <h2>{GAMES[id].name}</h2>
            <p>{INTRO[id].text}</p>
            <p>2 to {GAMES[id].seats} players</p>
            <button className="primary" onClick={() => void run('create', id)}>Create {GAMES[id].name} room</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
