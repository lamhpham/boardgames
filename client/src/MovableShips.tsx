import { useRef, useState, type PointerEvent } from 'react';
import { SEA_SIZE, touchingShips, type Ship } from '@cards/engine';
import { shipStyle } from './Sea';
import { squareBeside, squareName } from './squares';

const rowOf = (square: number) => Math.floor(square / SEA_SIZE);
const columnOf = (square: number) => square % SEA_SIZE;
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

/** The ship as near to this place as the grid allows. */
function put(ship: Ship, row: number, column: number, upright = ship.upright): Ship {
  const top = clamp(row, SEA_SIZE - (upright ? ship.length : 1));
  const left = clamp(column, SEA_SIZE - (upright ? 1 : ship.length));
  return { ...ship, upright, square: top * SEA_SIZE + left };
}

function pointed(e: PointerEvent<HTMLElement>) {
  const sea = e.currentTarget.parentElement!.getBoundingClientRect();
  return { row: Math.floor(((e.clientY - sea.top) / sea.height) * SEA_SIZE), column: Math.floor(((e.clientX - sea.left) / sea.width) * SEA_SIZE) };
}

/** Your ships while you place them: drag to move, tap to turn. They lie directly on a Sea. */
export function MovableShips({ fleet, onChange }: { fleet: Ship[]; onChange: (fleet: Ship[]) => void }) {
  /** The ship under the finger, and how far from its first square the finger is. */
  const [grip, setGrip] = useState<{ id: string; rows: number; columns: number } | null>(null);
  /** The pointer has already moved or turned the ship, so the click that follows must do nothing. */
  const handled = useRef(false);
  const touching = touchingShips(fleet);

  function change(ship: Ship, next: Ship) {
    if (next.square !== ship.square || next.upright !== ship.upright) onChange(fleet.map((s) => (s === ship ? next : s)));
  }

  const turn = (ship: Ship) => change(ship, put(ship, rowOf(ship.square), columnOf(ship.square), !ship.upright));

  return fleet.map((ship) => (
    <button
      key={ship.id}
      className={'ship' + (touching.includes(ship) ? ' touching' : '') + (grip?.id === ship.id ? ' lifted' : '')}
      style={shipStyle(ship)}
      aria-label={`${ship.id}, ${ship.length} squares ${ship.upright ? 'down' : 'across'} from ${squareName(ship.square, SEA_SIZE)}${touching.includes(ship) ? ', touches another ship' : ''}. Press to turn, arrow keys to move.`}
      onKeyDown={(e) => {
        const next = squareBeside(ship.square, e.key, SEA_SIZE);
        if (next === null) return;
        e.preventDefault();
        change(ship, put(ship, rowOf(next), columnOf(next)));
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = pointed(e);
        handled.current = false;
        setGrip({ id: ship.id, rows: at.row - rowOf(ship.square), columns: at.column - columnOf(ship.square) });
      }}
      onPointerMove={(e) => {
        if (grip?.id !== ship.id || !e.isPrimary) return;
        const at = pointed(e);
        const row = at.row - grip.rows;
        const column = at.column - grip.columns;
        if (row === rowOf(ship.square) && column === columnOf(ship.square)) return;
        handled.current = true;
        change(ship, put(ship, row, column));
      }}
      onPointerUp={() => {
        // Not left to the click: phones send none for a tap soon after a quick drag.
        if (grip?.id !== ship.id || handled.current) return;
        handled.current = true;
        turn(ship);
      }}
      onLostPointerCapture={() => setGrip(null)}
      onClick={(e) => {
        // The keyboard clicks without a pointer, which detail 0 shows.
        if (e.detail === 0 || !handled.current) turn(ship);
      }}
    />
  ));
}
