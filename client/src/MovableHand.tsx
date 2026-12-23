import { useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react';
import type { Card as CardId } from '@cards/engine';
import { Card } from './Card';

/** A pointer that moves less than this is a tap. */
const SLOP = 7;
/** Between two cards of a dragged group, in card widths. */
const GROUP_STEP = 0.34;

// The width where style.css changes to the phone layout.
const PHONE = matchMedia('(max-width: 44rem)');
function onLayoutChange(change: () => void) {
  PHONE.addEventListener('change', change);
  return () => PHONE.removeEventListener('change', change);
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

interface Press {
  card: CardId;
  /** Where the pointer went down. */
  x: number;
  y: number;
  /** The pointer, from the corner of the card. */
  gripX: number;
  gripY: number;
  /** Null while the press is still a tap. */
  drag: Drag | null;
}

interface Drag {
  card: CardId;
  /** Everything that moves, in Hand order. */
  group: CardId[];
  /** The first card of the group, from the corner of the Hand. */
  x: number;
  y: number;
  step: number;
  /** Where the group lands, counted among the cards that are not dragged. */
  to: number;
}

interface Props {
  cards: CardId[];
  selected: CardId[];
  onToggle: (card: CardId) => void;
  onMove: (cards: CardId[]) => void;
}

/** Your Hand in Tien Len: tap a card to select it, drag it to move it. */
export function MovableHand({ cards, selected, onToggle, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  /** The pointer has already done its work, so the click that follows must do nothing. */
  const handled = useRef(false);
  const [lastDrag, setDrag] = useState<Drag | null>(null);
  const phone = useSyncExternalStore(onLayoutChange, () => PHONE.matches);
  const twoRows = phone && cards.length > 7;
  const upper = twoRows ? Math.ceil(cards.length / 2) : cards.length;
  // The dragged card can be played meanwhile, when time runs out. That ends the drag.
  const drag = lastDrag && cards.includes(lastDrag.card) ? lastDrag : null;
  const shown = drag ? moved(drag) : cards;

  function moved({ group, to }: Drag) {
    const rest = cards.filter((c) => !group.includes(c));
    return [...rest.slice(0, to), ...group.filter((c) => cards.includes(c)), ...rest.slice(to)];
  }

  /** The place in the Hand for a card with its corner here. The steps are those of style.css. */
  function placeAt(x: number, y: number, card: HTMLElement) {
    const { clientWidth: width, clientHeight: height } = box.current!;
    const lower = twoRows && y > (height - card.offsetHeight) * 0.66;
    const count = lower ? cards.length - upper : upper;
    const step = Math.min(card.offsetWidth * 0.68, (width - card.offsetWidth) / Math.max(count - 1, 1));
    const left = (width - card.offsetWidth - step * (count - 1)) / 2;
    return (lower ? upper : 0) + clamp(Math.round((x - left) / step), 0, count - 1);
  }

  /** The drag with the pointer here, or null while it is still a tap. */
  function dragTo(e: PointerEvent<HTMLElement>): Drag | null {
    const from = press.current!;
    const { card } = from;
    if (!from.drag && Math.hypot(e.clientX - from.x, e.clientY - from.y) < SLOP) return null;
    const group = from.drag?.group ?? (selected.includes(card) ? cards.filter((c) => selected.includes(c)) : [card]);
    const { offsetWidth: width, offsetHeight: height } = e.currentTarget;
    const hand = box.current!.getBoundingClientRect();
    const felt = box.current!.parentElement!.getBoundingClientRect();
    const step = Math.min(width * GROUP_STEP, (hand.width - width) / Math.max(group.length - 1, 1));
    // Always in full on the felt, 4 px from its edge, or the felt would scroll.
    const x = clamp(e.clientX - from.gripX - group.indexOf(card) * step, felt.left + 4, felt.right - 4 - width - (group.length - 1) * step) - hand.left;
    const y = clamp(e.clientY - from.gripY, felt.top + 4, felt.bottom - 4 - height) - hand.top;
    return { card, group, x, y, step, to: Math.min(cards.length - group.length, placeAt(x, y, e.currentTarget)) };
  }

  function stop() {
    press.current = null;
    handled.current = true;
    setDrag(null);
  }

  return (
    <div ref={box} className={'fan movable' + (twoRows ? ' in-two' : '')} role="group" aria-label="Your hand">
      {/* Always in the same order in the page, because moving an element would stop its drag and its slide. */}
      {[...cards].sort((a, b) => a - b).map((card) => {
        const place = shown.indexOf(card);
        const lower = place >= upper;
        const column = lower ? place - upper : place;
        const columns = lower ? cards.length - upper : upper;
        const off = twoRows ? 0 : column - (columns - 1) / 2;
        const dragged = drag?.group.includes(card);
        const style: CSSProperties & Record<`--${string}`, number> = {
          '--column': column, '--columns': columns, '--row': lower ? 1 : 0, '--z': place + (dragged ? cards.length : 0), rotate: off * 1.5 + 'deg', translate: `0 ${off ** 2 * 0.045}rem`,
        };
        if (drag && dragged) Object.assign(style, { left: drag.x + drag.group.indexOf(card) * drag.step, top: drag.y, rotate: 'none', translate: 'none' });
        return (
          <span
            key={card}
            className={dragged ? 'dragged' : ''}
            style={style}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              // From the start, or a quick mouse would be over another card before the drag begins.
              e.currentTarget.setPointerCapture(e.pointerId);
              const hand = box.current!.getBoundingClientRect();
              handled.current = false;
              press.current = { card, x: e.clientX, y: e.clientY, gripX: e.clientX - hand.left - e.currentTarget.offsetLeft, gripY: e.clientY - hand.top - e.currentTarget.offsetTop, drag: null };
            }}
            onPointerMove={(e) => {
              if (press.current?.card !== card || !e.isPrimary) return;
              press.current.drag = dragTo(e);
              setDrag(press.current.drag);
            }}
            onPointerUp={(e) => {
              if (press.current?.card !== card || !e.isPrimary) return;
              const { drag: end } = press.current;
              stop();
              // A tap is not left to the click: phones send none for a tap soon after a quick drag.
              if (end) onMove(moved(end));
              else onToggle(card);
            }}
            // Also follows a cancelled pointer. After a normal end there is nothing left to stop.
            onLostPointerCapture={() => {
              if (press.current?.card === card) stop();
            }}
          >
            <Card
              card={card}
              selected={selected.includes(card)}
              onClick={(e) => {
                // The keyboard clicks without a pointer, which detail 0 shows.
                if (e.detail === 0 || !handled.current) onToggle(card);
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
