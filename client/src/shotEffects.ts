import { useEffect, useState } from 'react';
import type { Shot } from '@cards/engine';
import { reducedMotion } from './Sea';

/** As long as the slowest effect of a Shot in style.css: the banner. */
const SHOW_MS = 2100;

/** The Shots of this Round whose effects still have to play. Those in the first view of a connection were fired before it. */
export function useFreshShots(connection: string | undefined, round: number, shots: Shot[]): Shot[] {
  /** How many Shots of this Round need no more effects. */
  const [shown, setShown] = useState({ connection, round, shots: shots.length });
  if (shown.connection !== connection) setShown({ connection, round, shots: shots.length });
  else if (shown.round !== round) setShown({ ...shown, round, shots: 0 });
  useEffect(() => {
    if (shots.length <= shown.shots) return;
    const timer = setTimeout(() => setShown((s) => ({ ...s, shots: shots.length })), reducedMotion() ? 0 : SHOW_MS);
    return () => clearTimeout(timer);
  }, [round, shots.length, shown.shots]);
  return shots.slice(shown.shots);
}
