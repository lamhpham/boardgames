import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { isSunk, SEA_SIZE, shipSquares, type Ship, type Shot } from '@cards/engine';
import { paintWater, paintWaves, SEA_PIXELS, shipPicture } from './pixels';
import { squareName } from './squares';

const percent = (squares: number) => (squares / SEA_SIZE) * 100 + '%';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where a ship lies on its sea, and its picture. */
export const shipStyle = (ship: Ship): CSSProperties => ({
  left: percent(ship.square % SEA_SIZE),
  top: percent(Math.floor(ship.square / SEA_SIZE)),
  width: percent(ship.upright ? 1 : ship.length),
  height: percent(ship.upright ? ship.length : 1),
  backgroundImage: `url(${shipPicture(ship)})`,
});

/** One grid of water. Whatever lies on it comes as children. Each seed gives other water. */
export function Sea({ label, seed, children }: { label: string; seed: number; children?: ReactNode }) {
  const water = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = water.current!.getContext('2d')!;
    const still = document.createElement('canvas');
    still.width = still.height = SEA_PIXELS;
    paintWater(still.getContext('2d')!, seed);
    let step = 0;
    const paint = () => {
      c.drawImage(still, 0, 0);
      paintWaves(c, step++, seed);
    };
    paint();
    // Only a few times a second, like old pixel games.
    const timer = setInterval(() => { if (!reducedMotion()) paint(); }, 190);
    return () => clearInterval(timer);
  }, [seed]);
  return (
    <div className="sea" role="group" aria-label={label + ', 10 by 10'}>
      <canvas ref={water} width={SEA_PIXELS} height={SEA_PIXELS} aria-hidden />
      <div className="sea-lines" />
      {children}
    </div>
  );
}

/** Ships that stay where they are. The Shots at them decide which ones are wrecks, and a fresh Shot shows it a little later. */
export function Ships({ fleet, shots = [], fresh = [] }: { fleet: Ship[]; shots?: Shot[]; fresh?: Shot[] }) {
  return fleet.map((ship) => {
    const squares = shipSquares(ship);
    const sunk = isSunk(ship, shots);
    const sinking = sunk && shots.some((shot) => fresh.includes(shot) && squares.includes(shot.square));
    return (
      <span key={ship.id} className={'ship' + (sinking ? ' sinking' : '')} role="img" aria-label={`${ship.id}, ${squareName(squares[0], SEA_SIZE)} to ${squareName(squares.at(-1)!, SEA_SIZE)}${sunk ? ', sunk' : ''}`} style={shipStyle(ship)}>
        {sunk && <i className="burnt" style={{ backgroundImage: `url(${shipPicture(ship, true)})` }} />}
      </span>
    );
  });
}
