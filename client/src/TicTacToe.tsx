import { useRef, useState, type ReactNode } from 'react';
import { BOARD_SIZE, type TicTacToeView } from '@cards/engine';
import { Mark } from './Mark';
import type { TableProps } from './Room';
import { isTouch, squareBeside, squareName } from './squares';
import { TimeLeft } from './Table';

const SQUARES = BOARD_SIZE * BOARD_SIZE;
const EMPTY_BOARD = Array<null>(SQUARES).fill(null);
const CENTRE = (SQUARES - 1) / 2;

interface Props extends Omit<TableProps<TicTacToeView | null>, 'turnText'> {
  /** Lies on top of the page while nobody plays, or null. */
  panel: ReactNode;
  /** Stands in for the moves between rounds. */
  nextRound: ReactNode;
}

function resultText({ result, round, seats }: TicTacToeView, you: string, nameOf: (id: string) => string) {
  const { winner, reason } = result!;
  const title = winner === null ? `Round ${round} is a draw.` : `${winner === you ? 'You win' : nameOf(winner) + ' wins'} round ${round}.`;
  const loser = seats.some((s) => s.id === you) && winner !== you ? 'You' : 'The other player';
  const why = {
    line: 'Five or more in a row.',
    full: 'The board is full.',
    time: loser + ' ran out of time.',
    gaveUp: loser + ' gave up.',
    left: loser + ' left.',
  }[reason];
  return <><b>{title}</b> {why}</>;
}

/** A page from a school notebook. It looks the same before, during and after a round, so nothing jumps. */
export function TicTacToe({ room, table, nameOf, act, bar, panel, nextRound }: Props) {
  const { you } = room;
  const [aimed, setAimed] = useState({ round: 0, square: -1 });
  const [cursor, setCursor] = useState(CENTRE);
  const squares = useRef<HTMLDivElement>(null);
  const board = table?.board ?? EMPTY_BOARD;
  const myTurn = table?.turn === you;
  const markOf = (id: string) => table?.seats.find((s) => s.id === id)?.mark;
  const myMark = markOf(you);
  // Only a free square in this round, so an old choice never comes back.
  const aim = myTurn && aimed.round === table.round && !board[aimed.square] ? aimed.square : null;

  const place = (square: number) => void act({ type: 'place', square });
  function press(square: number, touch: boolean) {
    if (!table || !myTurn || board[square]) return;
    if (touch && aim !== square) setAimed({ round: table.round, square });
    else place(square);
  }

  let status: ReactNode = 'Five in a row wins. Whoever goes first plays X.';
  if (table?.playing) {
    if (aim !== null) status = `Tap again to place ${myMark} at ${squareName(aim, BOARD_SIZE)}.`;
    else status = (myTurn ? `Your turn. You are ${myMark}.` : `${nameOf(table.turn!)}’s turn.`) + (table.last === null ? '' : ` Last: ${squareName(table.last, BOARD_SIZE)}`);
  } else if (table) status = resultText(table, you, nameOf);

  const other = room.players.find((p) => p.id !== you);
  const person = (id: string, name: string, connected: boolean) => (
    <li className={(id === you ? 'mine' : '') + (table?.turn === id ? ' active' : '')} aria-current={table?.turn === id}>
      <b>{name}</b>
      {markOf(id) && <span role="img" aria-label={'Plays ' + markOf(id)}><Mark mark={markOf(id)!} /></span>}
      {connected ? <Tally points={table?.points[id] ?? 0} /> : <small>Reconnecting</small>}
      {table?.turn === id && room.deadline !== null && room.settings.responseSeconds !== null && <TimeLeft deadline={room.deadline} total={room.settings.responseSeconds} />}
    </li>
  );

  return (
    <>
      <div className={'notebook' + (myMark === 'O' ? ' plays-o' : '')}>
        <ul className="score" aria-label="Players">
          {person(you, 'You', true)}
          {other ? person(other.id, other.name, other.connected) : <li><b>Empty seat</b></li>}
        </ul>
        <p className={'outcome' + (table?.result ? ' over' : '') + (table?.result && table.result.winner !== you && table.result.winner !== null ? ' lost' : '')} aria-live="polite"><span>{status}</span></p>
        <div className="fit">
          <div className="ruled" />
          <div
            ref={squares}
            className={'squares' + (myTurn ? ' live' : '') + (table?.line.length ? ' decided' : '')}
            role="group"
            aria-label="Board, 15 by 15. The arrow keys move between squares."
            inert={panel !== null}
            onKeyDown={(e) => {
              const next = squareBeside(cursor, e.key, BOARD_SIZE);
              if (next === null) return;
              e.preventDefault();
              (squares.current!.children[next] as HTMLElement).focus();
            }}
          >
            {board.map((mark, square) => (
              <button
                key={square}
                className={[!mark && 'free', square === table?.last && 'newest', table?.line.includes(square) && 'winning', square === aim && 'aimed'].filter(Boolean).join(' ')}
                aria-label={squareName(square, BOARD_SIZE) + ', ' + (mark ?? (square === aim ? 'chosen' : 'empty'))}
                tabIndex={square === cursor ? 0 : -1}
                onFocus={() => setCursor(square)}
                onClick={(e) => press(square, isTouch(e))}
              >
                {mark ? <Mark mark={mark} square={square} /> : myTurn && <Mark mark={myMark!} square={square} />}
              </button>
            ))}
          </div>
          {panel}
        </div>
      </div>
      <footer className="dock two-rows">
        {bar}
        <div className="moves">
          {table?.playing ? (
            <button className="primary confirm-move" disabled={aim === null} onClick={() => place(aim!)}>
              {'Place ' + (myMark ?? '') + (aim === null ? '' : ' at ' + squareName(aim, BOARD_SIZE))}
            </button>
          ) : nextRound}
        </div>
      </footer>
    </>
  );
}

/** Points as pen strokes, in bundles of five. */
function Tally({ points }: { points: number }) {
  if (points === 0) return <small>No points yet</small>;
  return (
    <span className="tally" role="img" aria-label={points + (points === 1 ? ' point' : ' points')}>
      {Array.from({ length: Math.ceil(points / 5) }, (_, bundle) => {
        const strokes = Math.min(5, points - bundle * 5);
        return (
          <svg key={bundle} viewBox="0 0 26 20">
            {Array.from({ length: Math.min(4, strokes) }, (_, i) => <path key={i} d={`M${4 + i * 5} 3 L${3 + i * 5} 17`} />)}
            {strokes === 5 && <path d="M0 14 L24 5" />}
          </svg>
        );
      })}
    </span>
  );
}
