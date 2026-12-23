import { useState, type KeyboardEvent } from 'react';

/** Columns have letters and rows have numbers, such as H8. */
export const squareName = (square: number, size: number) => String.fromCharCode(65 + (square % size)) + (Math.floor(square / size) + 1);

/** True for a tap by a finger or a pen, which hits less exactly than a mouse. */
export const isTouch = (event: { nativeEvent: Event }) => ['touch', 'pen'].includes((event.nativeEvent as PointerEvent).pointerType);

const ARROWS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** The square an arrow key leads to, or null for another key or beyond the edge. */
export function squareBeside(square: number, key: string, size: number): number | null {
  if (!(key in ARROWS)) return null;
  const row = Math.floor(square / size) + ARROWS[key][0];
  const column = (square % size) + ARROWS[key][1];
  return row >= 0 && column >= 0 && row < size && column < size ? row * size + column : null;
}

/** The arrow keys move between the squares of a grid, and the Tab key stops at only one of them. The squares must be its direct children. */
export function useArrowKeys(size: number, start: number) {
  const [cursor, setCursor] = useState(start);
  return {
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const next = squareBeside(cursor, e.key, size);
      if (next === null) return;
      e.preventDefault();
      (e.currentTarget.children[next] as HTMLElement).focus();
    },
    squareProps: (square: number) => ({ tabIndex: square === cursor ? 0 : -1, onFocus: () => setCursor(square) }),
  };
}
