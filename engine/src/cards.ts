/** 0..51 in Tien Len order: rank 3..A,2 (card >> 2), then suit spades, clubs, diamonds, hearts (card & 3). */
export type Card = number;

export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export const SUITS = ['♠', '♣', '♦', '♥'];
export const DECK: Card[] = Array.from({ length: 52 }, (_, i) => i);

export const rankOf = (card: Card) => card >> 2;
export const suitOf = (card: Card) => card & 3;
export const isRed = (card: Card) => suitOf(card) >= 2;

/** Reads cards written like "3♠ 10♥ 2♦". */
export function parseCards(text: string): Card[] {
  return text.split(' ').filter(Boolean).map((t) => {
    const rank = RANKS.indexOf(t.slice(0, -1));
    const suit = SUITS.indexOf(t.slice(-1));
    if (rank < 0 || suit < 0) throw new Error('Bad card: ' + t);
    return rank * 4 + suit;
  });
}
