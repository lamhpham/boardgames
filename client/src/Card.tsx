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
