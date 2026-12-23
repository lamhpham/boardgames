import { useRef, useState, type ReactNode } from 'react';
import { defaultSettings, GAMES, parseCards, type GameId } from '@cards/engine';
import type { Run } from './App';
import { Cards } from './Card';
import { Mark } from './Mark';
import { shipPicture } from './pixels';
import { Rules } from './Rules';
import { SettingsFields } from './SettingsFields';
import { send } from './socket';

const hand = (cards: string) => <Cards cards={parseCards(cards)} />;
const page = (marks: string) => <span className="page">{[...marks].map((m, i) => <i key={i}>{(m === 'X' || m === 'O') && <Mark mark={m} square={i} />}</i>)}</span>;

const ships = (
  <span className="flotilla">
    {([['battleship', 4], ['destroyer', 2], ['cruiser', 3]] as const).map(([id, length]) => (
      <i key={id} style={{ width: length + 'em', backgroundImage: `url(${shipPicture({ id, length, upright: false })})` }} />
    ))}
  </span>
);

/** tileText stands in for the number of players on the tile. */
const INTRO: Record<GameId, { art: ReactNode; text: string; tileText?: string }> = {
  tienlen: { art: hand('3♠ 2♦ 2♥'), text: 'Empty your hand first. Chop the 2s.' },
  blackjack: { art: hand('A♠ K♥'), text: 'Beat the dealer, and outlast your friends.' },
  poker: { art: hand('Q♠ K♠ A♠'), text: 'No-limit Texas Hold’em until one player has all the chips.' },
  tictactoe: { art: page('X OOXO  X'), text: 'For two players. Get five in a row on a 15×15 board.', tileText: '15×15, five in a row' },
  battleship: { art: ships, text: 'For two players. Hide your five ships, then sink the other fleet.', tileText: '2 players' },
};

const playersText = ({ minPlayers, seats }: (typeof GAMES)[GameId]) => `${minPlayers} to ${seats} players`;

export function Landing({ run, removal }: { run: Run; removal: string | null }) {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [game, setGame] = useState<GameId>('tienlen');
  const [settings, setSettings] = useState(() => defaultSettings('tienlen'));
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <main className="landing">
      <h1>Play party games with friends</h1>
      {removal && <p className="problem" role="alert">{removal}</p>}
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
              <span className="art" aria-hidden>{INTRO[id].art}</span>
              <b>{GAMES[id].name}</b>
              <small>{INTRO[id].tileText ?? playersText(GAMES[id])}</small>
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className="create" aria-labelledby="create-title">
        <h2 id="create-title">{GAMES[game].name}</h2>
        <p>{INTRO[game].text}</p>
        <form method="dialog">
          <SettingsFields game={game} settings={settings} onChange={setSettings} />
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
