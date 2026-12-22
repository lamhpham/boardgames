import { isRed, RANKS, rankOf, SUITS, suitOf, type Card as CardId } from '@cards/engine';

const SUIT_NAMES = ['spades', 'clubs', 'diamonds', 'hearts'];

/** Shows one card, face down when it is null. With onClick it becomes a toggle. */
export function Card({ card, onClick, selected }: { card: CardId | null; onClick?: () => void; selected?: boolean }) {
  if (card === null) return <span className="card back" role="img" aria-label="Face-down card" />;
  const rank = RANKS[rankOf(card)];
  const label = rank + ' of ' + SUIT_NAMES[suitOf(card)];
  const className = 'card' + (isRed(card) ? ' red' : '');
  // The selector keeps phones from drawing the suits as emoji.
  const face = (
    <>
      <b>{rank}</b>
      <i>{SUITS[suitOf(card)] + '\u{FE0E}'}</i>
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
