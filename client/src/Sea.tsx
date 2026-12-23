import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { isSunk, SEA_SIZE, shipSquares, type Ship, type Shot } from '@cards/engine';
import { paintWater, paintWaves, SEA_PIXELS, shipPicture } from './pixels';
import { squareName } from './squares';

const percent = (squares: number) => (squares / SEA_SIZE) * 100 + '%';

/** Where a ship lies on its sea, and its picture. */
export const shipStyle = (ship: Ship, burnt = false): CSSProperties => ({
  left: percent(ship.square % SEA_SIZE),
  top: percent(Math.floor(ship.square / SEA_SIZE)),
  width: percent(ship.upright ? 1 : ship.length),
  height: percent(ship.upright ? ship.length : 1),
  backgroundImage: `url(${shipPicture(ship, burnt)})`,
});

/** One grid of water. Whatever lies on it comes as children. Each seed gives other water. */
export function Sea({ label, seed, children }: { label: string; seed: number; children?: ReactNode }) {
  const water = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = water.current!.getContext('2d')!;
    paintWater(c, seed);
    paintWaves(c, 0, seed);
  }, [seed]);
  return (
    <div className="sea" role="group" aria-label={label + ', 10 by 10'}>
      <canvas ref={water} width={SEA_PIXELS} height={SEA_PIXELS} aria-hidden />
      <div className="sea-lines" />
      {children}
    </div>
  );
}

/** Ships that stay where they are. The Shots at them decide which ones are wrecks. */
export function Ships({ fleet, shots = [] }: { fleet: Ship[]; shots?: Shot[] }) {
  return fleet.map((ship) => {
    const squares = shipSquares(ship);
    const sunk = isSunk(ship, shots);
    return <span key={ship.id} className="ship" role="img" aria-label={`${ship.id}, ${squareName(squares[0], SEA_SIZE)} to ${squareName(squares.at(-1)!, SEA_SIZE)}${sunk ? ', sunk' : ''}`} style={shipStyle(ship, sunk)} />;
  });
}
