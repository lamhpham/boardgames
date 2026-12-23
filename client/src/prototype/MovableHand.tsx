// PROTOTYPE, throwaway. Three ways to move cards in a Hand.
// A: the cards make room while the card slides through them. B: the card lifts off and a wide gap shows where it will go. C: like A, in two rows with more of each card in view.
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Card as CardId } from '@cards/engine';
import { Card } from '../Card';

export type Variant = 'A' | 'B' | 'C';

/** Less than this is a tap. */
const SLOP = 7;
/** In B, the gap is this many cards wide. */
const GAP = 2;

interface Drag {
  card: CardId;
  /** Everything that moves, in Hand order. */
  group: CardId[];
  /** The finger, from the corner of the Hand. */
  x: number;
  y: number;
  /** The finger, from the corner of the card. */
  gripX: number;
  gripY: number;
  to: number;
}

interface Props {
  variant: Variant;
  cards: CardId[];
  selected: CardId[];
  onToggle: (card: CardId) => void;
  onMove: (cards: CardId[]) => void;
}

export function MovableHand({ variant, cards, selected, onToggle, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ card: CardId; x: number; y: number } | null>(null);
  /** The pointer has already done something, so the click that follows must not. */
  const handled = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const twoRows = variant === 'C' && cards.length > 7;
  const top = twoRows ? Math.ceil(cards.length / 2) : 0;

  const rest = drag ? cards.filter((c) => !drag.group.includes(c)) : cards;
  const shown = drag ? [...rest.slice(0, drag.to), ...drag.group, ...rest.slice(drag.to)] : cards;

  /** Column, columns in the row, and row of a place in the Hand. */
  function spot(place: number, count: number): [number, number, number] {
    if (!twoRows) return [place, count, 0];
    return place < top ? [place, top, 0] : [place - top, count - top, 1];
  }

  /** The place in the Hand under the dragged card. */
  function placeAt(x: number, y: number, group: number) {
    const width = box.current!.clientWidth;
    const card = box.current!.querySelector<HTMLElement>('.card')!;
    const row = twoRows && y > card.offsetHeight * 0.35 ? 1 : 0;
    const count = twoRows ? (row ? cards.length - top : top) : cards.length;
    const step = Math.min(card.offsetWidth * 0.68, (width - card.offsetWidth) / Math.max(count - 1, 1));
    const left = width / 2 - (step * (count - 1) + card.offsetWidth) / 2;
    const column = Math.max(0, Math.min(count - 1, Math.round((x - left) / step)));
    return Math.min(cards.length - group, (row ? top : 0) + column);
  }

  function onPointerMove(e: PointerEvent<HTMLElement>, card: CardId) {
    if (press.current?.card !== card) return;
    const area = box.current!.getBoundingClientRect();
    const x = e.clientX - area.left;
    const y = e.clientY - area.top;
    let now = drag;
    if (!now) {
      if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < SLOP) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const group = selected.includes(card) ? cards.filter((c) => selected.includes(c)) : [card];
      now = { card, group, x, y, gripX: press.current.x - area.left - e.currentTarget.offsetLeft, gripY: press.current.y - area.top - e.currentTarget.offsetTop, to: 0 };
    }
    // The first card of a group decides where the group goes.
    const lead = now.group.indexOf(card) * fanStep();
    setDrag({ ...now, x, y, to: placeAt(x - now.gripX - lead, y - now.gripY, now.group.length) });
  }

  /** How far apart the cards of a dragged group are. */
  const fanStep = () => (box.current?.querySelector<HTMLElement>('.card')?.offsetWidth ?? 0) * 0.34;

  function end(card: CardId, cancelled: boolean) {
    if (press.current?.card !== card) return;
    press.current = null;
    if (drag) {
      handled.current = true;
      if (!cancelled) onMove(shown);
      setDrag(null);
    } else if (!cancelled) {
      // Not left to the click: phones send none for a tap soon after a quick drag.
      handled.current = true;
      onToggle(card);
    }
  }

  // Always in the same order in the page, because moving an element would stop its drag and its slide.
  const stable = [...cards].sort((a, b) => a - b);
  return (
    <div ref={box} className={'fan movable way-' + variant + (twoRows ? ' two' : '') + (drag ? ' busy' : '')} role="group" aria-label="Your hand">
      {stable.map((card) => {
        const place = shown.indexOf(card);
        let [column, columns, row] = spot(place, cards.length);
        const held = drag !== null && drag.group.includes(card);
        if (drag && variant === 'B' && !held) {
          const at = rest.indexOf(card);
          [column, columns, row] = [at < drag.to ? at : at + GAP, rest.length + GAP, 0];
        }
        const off = column - (columns - 1) / 2;
        const style: CSSProperties & Record<`--${string}`, number> = { '--i': column, '--m': columns, '--row': row, '--turn': twoRows ? 0 : off * 1.5, '--dip': twoRows ? 0 : off ** 2 * 0.045, zIndex: place + (held ? 50 : 0) };
        if (held) {
          const lead = drag.group.indexOf(card) - drag.group.indexOf(drag.card);
          style.left = drag.x - drag.gripX + lead * fanStep();
          style.top = drag.y - drag.gripY;
        }
        return (
          <span
            key={card}
            className={held ? 'held-card' : ''}
            style={style}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              handled.current = false;
              press.current = { card, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => onPointerMove(e, card)}
            onPointerUp={() => end(card, false)}
            onPointerCancel={() => end(card, true)}
            // The keyboard clicks without a pointer, which detail 0 shows.
            onClickCapture={(e) => { if (e.detail !== 0 && handled.current) e.stopPropagation(); }}
          >
            <Card card={card} selected={selected.includes(card)} onClick={() => onToggle(card)} />
          </span>
        );
      })}
    </div>
  );
}
