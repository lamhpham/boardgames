import { useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react';
import type { Card as CardId } from '@cards/engine';
import { Card, fanTilt } from './Card';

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
  /** The only pointer that counts until it is up: a second finger must not end the drag. */
  pointer: number;
  /** Where it went down. */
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
  /** Everything that moves. */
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
  /** A pointer does its work when it goes up, so the click that follows must do nothing. */
  const handled = useRef(false);
  const [lastDrag, setDrag] = useState<Drag | null>(null);
  const phone = useSyncExternalStore(onLayoutChange, () => PHONE.matches);
  const twoRows = phone && cards.length > 7;
  const upper = twoRows ? Math.ceil(cards.length / 2) : cards.length;
  // The dragged card can be played meanwhile, when time runs out. That ends the drag.
  const drag = lastDrag && cards.includes(lastDrag.card) ? lastDrag : null;
  const group = drag ? inHandOrder(drag.group) : [];
  const shown = drag ? moved(drag) : cards;

  /** Sort can change the order during a drag, and time running out can play a card of the group. */
  function inHandOrder(group: CardId[]) {
    return cards.filter((c) => group.includes(c));
  }

  function moved({ group, to }: Drag) {
    const rest = cards.filter((c) => !group.includes(c));
    return [...rest.slice(0, to), ...inHandOrder(group), ...rest.slice(to)];
  }

  const columnsIn = (lower: boolean) => (lower ? cards.length - upper : upper);

  /** The place in the Hand for a card with its corner here. The steps are those of style.css. */
  function placeAt(x: number, y: number, card: HTMLElement) {
    const { clientWidth: width, clientHeight: height } = box.current!;
    // Two thirds of the way down, not half, so that a card on its way along the upper row may sink a little.
    const lower = twoRows && y > (height - card.offsetHeight) * 0.66;
    const count = columnsIn(lower);
    const step = Math.min(card.offsetWidth * 0.68, (width - card.offsetWidth) / Math.max(count - 1, 1));
    const left = (width - card.offsetWidth - step * (count - 1)) / 2;
    return (lower ? upper : 0) + clamp(Math.round((x - left) / step), 0, count - 1);
  }

  /** The drag with the pointer here, or null while it is still a tap. */
  function dragTo(e: PointerEvent<HTMLElement>): Drag | null {
    const from = press.current!;
    const { card } = from;
    if (!from.drag && Math.hypot(e.clientX - from.x, e.clientY - from.y) < SLOP) return null;
    const group = inHandOrder(from.drag?.group ?? (selected.includes(card) ? selected : [card]));
    const index = group.indexOf(card);
    const { offsetWidth: width, offsetHeight: height } = e.currentTarget;
    const area = box.current!.getBoundingClientRect();
    const table = box.current!.parentElement!.getBoundingClientRect();
    const step = Math.min(width * GROUP_STEP, (area.width - width) / Math.max(group.length - 1, 1));
    const left = e.clientX - from.gripX;
    const top = e.clientY - from.gripY;
    // Always in full on the table, 4 px from its edge, or the table would scroll.
    const x = clamp(left - index * step, table.left + 4, table.right - 4 - width - (group.length - 1) * step) - area.left;
    const y = clamp(top, table.top + 4, table.bottom - 4 - height) - area.top;
    // The card under the finger lands there. A wide group stops at the edge of the table before the finger does.
    const to = clamp(placeAt(left - area.left, top - area.top, e.currentTarget) - index, 0, cards.length - group.length);
    return { card, group, x, y, step, to };
  }

  function stop() {
    press.current = null;
    setDrag(null);
  }

  return (
    <div ref={box} className={'fan movable' + (twoRows ? ' in-two' : '')} role="group" aria-label="Your hand">
      {/* Always in the same order in the page, because moving an element would stop its drag and its slide. */}
      {[...cards].sort((a, b) => a - b).map((card) => {
        const place = shown.indexOf(card);
        const lower = place >= upper;
        const column = lower ? place - upper : place;
        const columns = columnsIn(lower);
        const dragged = group.includes(card);
        // Without capture, as when its card is played, the same pointer reaches other cards.
        const follows = (e: PointerEvent) => press.current?.card === card && press.current.pointer === e.pointerId;
        const style: CSSProperties & Record<`--${string}`, number> = {
          '--column': column, '--columns': columns, '--row': lower ? 1 : 0, '--z': place + (dragged ? cards.length : 0), ...fanTilt(twoRows ? 0 : column - (columns - 1) / 2),
        };
        if (drag && dragged) Object.assign(style, { left: drag.x + group.indexOf(card) * drag.step, top: drag.y, rotate: 'none', translate: 'none' });
        return (
          <span
            key={card}
            className={dragged ? 'dragged' : ''}
            style={style}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              // From the start, or a quick mouse would be over another card before the drag begins.
              e.currentTarget.setPointerCapture(e.pointerId);
              const area = box.current!.getBoundingClientRect();
              handled.current = true;
              press.current = { card, pointer: e.pointerId, x: e.clientX, y: e.clientY, gripX: e.clientX - area.left - e.currentTarget.offsetLeft, gripY: e.clientY - area.top - e.currentTarget.offsetTop, drag: null };
            }}
            onPointerMove={(e) => {
              if (!follows(e)) return;
              const next = dragTo(e);
              press.current!.drag = next;
              setDrag(next);
            }}
            onPointerUp={(e) => {
              if (!follows(e)) return;
              const { drag: end } = press.current!;
              stop();
              // A tap is not left to the click: phones send none for a tap soon after a quick drag.
              if (end) onMove(moved(end));
              else onToggle(card);
            }}
            // Also follows a cancelled pointer. After a normal end there is nothing left to stop.
            onLostPointerCapture={(e) => {
              if (follows(e)) stop();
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
