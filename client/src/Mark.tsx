import type { CSSProperties } from 'react';
import type { Mark as MarkName } from '@cards/engine';

/** X or O in pen. Each square draws it a little differently, like handwriting. */
export function Mark({ mark, square = 3 }: { mark: MarkName; square?: number }) {
  const wobble = (n: number) => ((square * 7 + n * 13) % 9) / 9 - 0.5;
  return (
    <svg className={'mark ' + mark.toLowerCase()} viewBox="0 0 20 20" aria-hidden style={{ '--tilt': wobble(1) * 16 + 'deg' } as CSSProperties}>
      {mark === 'X' ? (
        <>
          <path d={`M4 ${4 + wobble(2) * 2} Q${10 + wobble(3) * 3} ${9 + wobble(4) * 2} 16 16`} pathLength="1" />
          <path d={`M16 ${4 + wobble(5) * 2} Q${10 + wobble(6) * 3} ${11 + wobble(7) * 2} 4 16`} pathLength="1" />
        </>
      ) : (
        <path d={`M${11 + wobble(2) * 2} 3.6 C4 2.8 2.6 10 5 14 S15 17.6 16.6 11 S13.5 3.6 9.5 4`} pathLength="1" />
      )}
    </svg>
  );
}
