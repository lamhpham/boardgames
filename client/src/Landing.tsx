import { useRef, useState } from 'react';
import { defaultSettings, GAMES, parseCards, RESPONSE_SECONDS, type GameId } from '@cards/engine';
import type { Run } from './App';
import { Cards } from './Card';
import { Rules } from './Rules';
import { secondsText } from './settingsText';
import { send } from './socket';

const INTRO: Record<GameId, { cards: string; text: string }> = {
  tienlen: { cards: '3♠ 2♦ 2♥', text: 'Empty your hand first. Chop the 2s.' },
  blackjack: { cards: 'A♠ K♥', text: 'Beat the dealer, and outlast your friends.' },
  poker: { cards: 'Q♠ K♠ A♠', text: 'No-limit Texas Hold’em until one player has all the chips.' },
};

const playersText = ({ minPlayers, seats }: (typeof GAMES)[GameId]) => `${minPlayers} to ${seats} players`;

export function Landing({ run }: { run: Run }) {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [game, setGame] = useState<GameId>('tienlen');
  const [settings, setSettings] = useState(() => defaultSettings('tienlen'));
  const { minPlayers, seats } = GAMES[game];
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <main className="landing">
      <h1>Play party games with friends</h1>
      <form
        className="join"
        onSubmit={(e) => {
          e.preventDefault();
          // Not through run: its message disappears, and a phone keyboard can cover it.
          void send('join', code).then(setProblem);
        }}
      >
        <input
          aria-label="Room code"
          aria-invalid={problem !== null}
          aria-describedby="join-problem"
          placeholder="Room code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setProblem(null);
          }}
          maxLength={6}
          autoComplete="off"
          required
        />
        <button>Join</button>
      </form>
      <p id="join-problem" className="problem" role="alert">{problem}</p>
      <h2>Or create a room</h2>
      <ul className="tiles">
        {(Object.keys(GAMES) as GameId[]).map((id) => (
          <li key={id}>
            <button
              aria-haspopup="dialog"
              onClick={() => {
                setGame(id);
                setSettings(defaultSettings(id));
                dialog.current?.showModal();
              }}
            >
              <span className="art" aria-hidden><Cards cards={parseCards(INTRO[id].cards)} /></span>
              <b>{GAMES[id].name}</b>
              <small>{playersText(GAMES[id])}</small>
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className="create" aria-labelledby="create-title">
        <h2 id="create-title">{GAMES[game].name}</h2>
        <p>{INTRO[game].text}</p>
        <form method="dialog">
          <label>
            Maximum players
            <select value={settings.maxPlayers} onChange={(e) => setSettings({ ...settings, maxPlayers: Number(e.target.value) })}>
              {Array.from({ length: seats - minPlayers + 1 }, (_, i) => <option key={i}>{minPlayers + i}</option>)}
            </select>
          </label>
          <label>
            Response time
            <select
              value={String(settings.responseSeconds)}
              onChange={(e) => setSettings({ ...settings, responseSeconds: RESPONSE_SECONDS[e.target.selectedIndex] })}
            >
              {RESPONSE_SECONDS.map((seconds) => <option key={seconds} value={String(seconds)}>{secondsText(seconds)}</option>)}
            </select>
          </label>
          <p>Anyone with the link can join.</p>
          <button>Cancel</button>
          <button className="primary" onClick={() => void run('create', { game, ...settings })}>Create room</button>
        </form>
        <details key={game}>
          <summary>Rules</summary>
          <Rules game={game} />
        </details>
      </dialog>
    </main>
  );
}
