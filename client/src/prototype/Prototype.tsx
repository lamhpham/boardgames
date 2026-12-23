// PROTOTYPE, throwaway. Tic-tac-toe and Battleship on /prototype, switched with ?game=ttt|ships. Never merge.
// The first round, with three looks for each game, is in commit 578624d.
import { useEffect } from 'react';
import { Shell } from '../Shell';
import { Notebook } from './Notebook';
import { SeaBattle } from './SeaBattle';
import { NAMES, useGame, type GameName } from './useGame';
import './proto.css';

export function Prototype() {
  const g = useGame(new URLSearchParams(location.search).get('game') === 'ships' ? 'ships' : 'ttt');
  useEffect(() => history.replaceState(null, '', '?game=' + g.game), [g.game]);
  return (
    <div className="proto">
      <Shell name={NAMES.you}><main className={'room ' + (g.game === 'ttt' ? 'vB' : 'vD')}>{g.game === 'ttt' ? <Notebook g={g} /> : <SeaBattle g={g} />}</main></Shell>
      <nav className="switcher" aria-label="Prototype controls">
        <b>Prototype</b>
        <select aria-label="Game" value={g.game} onChange={(e) => g.pick(e.target.value as GameName)}><option value="ttt">Tic-tac-toe</option><option value="ships">Battleship</option></select>
        <select aria-label="Jump to" value="" onChange={(e) => (e.target.value === 'setup' ? g.leave() : e.target.value === 'new' ? g.start() : g.almost(e.target.value as 'you' | 'bot'))}>
          <option value="" disabled>Jump to</option><option value="setup">Settings</option><option value="new">New round</option><option value="you">You are about to win</option><option value="bot">You are about to lose</option>
        </select>
      </nav>
    </div>
  );
}
