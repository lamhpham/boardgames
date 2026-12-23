import { useRef, useState } from 'react';
import { isSunk, SEA_SIZE, shipSquares, type Ship, type Shot } from '@cards/engine';
import { firePicture } from './pixels';
import { squareBeside, squareName } from './squares';

interface Props {
  /** The ships the viewer may see here. */
  fleet: Ship[];
  /** The Shots at this sea. */
  shots: Shot[];
  /** True when there is no ship but those in the fleet. */
  known: boolean;
  /** The square chosen for the next Shot. */
  aim?: number | null;
  /** Only while the viewer may shoot here. */
  onPress?: (square: number) => void;
  inert: boolean;
}

/** A button for every square of a Sea, with the Shots on them. They lie on top of its ships. */
export function SeaSquares({ fleet, shots, known, aim = null, onPress, inert }: Props) {
  const [cursor, setCursor] = useState(0);
  const squares = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={squares}
      className={'sea-squares' + (onPress ? ' shootable' : '')}
      role="group"
      aria-label="Squares. The arrow keys move between them."
      inert={inert}
      onKeyDown={(e) => {
        const next = squareBeside(cursor, e.key, SEA_SIZE);
        if (next === null) return;
        e.preventDefault();
        (squares.current!.children[next] as HTMLElement).focus();
      }}
    >
      {Array.from({ length: SEA_SIZE * SEA_SIZE }, (_, square) => {
        const shot = shots.find((s) => s.square === square);
        const ship = fleet.find((s) => shipSquares(s).includes(square));
        const sunk = ship !== undefined && isSunk(ship, shots);
        let about = known ? 'empty' : 'not shot at yet';
        if (shot) about = sunk ? 'sunk' : shot.hit ? 'hit' : 'miss';
        else if (ship) about = 'not hit';
        else if (square === aim) about = 'chosen';
        return (
          <button
            key={square}
            className={[shot ? (shot.hit ? 'burning' : 'missed') : 'unshot', sunk && 'wrecked', square === aim && 'aimed'].filter(Boolean).join(' ')}
            aria-label={[squareName(square, SEA_SIZE), ship?.id, about].filter(Boolean).join(', ')}
            tabIndex={square === cursor ? 0 : -1}
            onFocus={() => setCursor(square)}
            onClick={() => onPress?.(square)}
          >
            {shot && <i style={shot.hit ? { backgroundImage: `url(${firePicture()})` } : undefined} />}
            {square === aim && (
              <svg viewBox="0 0 16 16" aria-hidden shapeRendering="crispEdges">
                <path d="M1 5V1H5 M11 1H15V5 M15 11V15H11 M5 15H1V11" />
                <path className="cross" d="M8 3V6 M8 10V13 M3 8H6 M10 8H13 M5 5H11V11H5Z" />
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}
