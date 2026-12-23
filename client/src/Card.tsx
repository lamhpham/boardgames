import type { CSSProperties } from 'react';
import { isRed, RANKS, rankOf, SUITS, suitOf, type Card as CardId } from '@cards/engine';

const COURT: Record<string, string> = { J: '♞', Q: '♛', K: '♚' };
const SUIT_NAMES = ['spades', 'clubs', 'diamonds', 'hearts'];

/** Shows one card, face down when it is null. With onClick it becomes a toggle. */
export function Card({ card, onClick, selected }: { card: CardId | null; onClick?: () => void; selected?: boolean }) {
  if (card === null) return <span className="card back" role="img" aria-label="Face-down card" />;
  const rank = RANKS[rankOf(card)];
  const label = rank + ' of ' + SUIT_NAMES[suitOf(card)];
  const className = 'card' + (isRed(card) ? ' red' : '');
  // The selector keeps phones from drawing the suits as emoji.
  const suit = SUITS[suitOf(card)] + '\u{FE0E}';
  const face = (
    <>
      <span className="corner"><b>{rank}</b><i>{suit}</i></span>
      <span className="pip">{COURT[rank] ? COURT[rank] + '\u{FE0E}' : suit}</span>
    </>
  );
  return onClick ? (
    <button type="button" className={className} aria-label={label} aria-pressed={selected} onClick={onClick}>{face}</button>
  ) : (
    <span className={className} role="img" aria-label={label}>{face}</span>
  );
}

export function Cards({ cards }: { cards: (CardId | null)[] }) {
  return <span className="cards">{cards.map((card, i) => <Card key={card ?? 'back' + i} card={card} />)}</span>;
}

/** Cards on one line, overlapping as much as the width needs. */
export function CardRow({ cards }: { cards: (CardId | null)[] }) {
  return (
    <span className="spread" style={{ '--n': cards.length } as CSSProperties}>
      {cards.map((card, i) => <Card key={card ?? 'back' + i} card={card} />)}
    </span>
  );
}

/** The viewer's Hand. With onToggle its cards can be selected. */
export function Fan({ cards, selected = [], onToggle }: { cards: CardId[]; selected?: CardId[]; onToggle?: (card: CardId) => void }) {
  const middle = (cards.length - 1) / 2;
  return (
    <div className="fan spread" role="group" aria-label="Your hand" style={{ '--n': cards.length } as CSSProperties}>
      {cards.map((card, i) => (
        <span key={card} style={{ rotate: (i - middle) * 1.5 + 'deg', translate: `0 ${(i - middle) ** 2 * 0.045}rem` }}>
          <Card card={card} selected={selected.includes(card)} onClick={onToggle && (() => onToggle(card))} />
        </span>
      ))}
    </div>
  );
}
