import { PLACING_SECONDS, REQUEST_SECONDS, RESPONSE_TEXT, type GameId } from '@cards/engine';

const MATCH_DEAL = 'The host starts each match. After that, the next round is dealt 15 seconds after the last result. The host can deal sooner.';

const ROUND_STARTS = 'The host starts the first round. The next ones start 15 seconds after the last result, once there are two players and everyone but the host is ready. The host can start sooner.';

const MATCH_CHANGES = 'before the first match and after a match ends';

const settingsRule = (covers: string, changes: string) =>
  `The host chooses the maximum number of players and the response time: ${RESPONSE_TEXT}. The host can change both ${changes}. If the new maximum is below the number of players in the room, the last to arrive are removed, but never the host. The response time covers ${covers}. With no limit, a connected player is waited for however long it takes. A lost seat is freed after 30 seconds in any case.`;

const RULES: Record<GameId, string[]> = {
  tienlen: [
    'Everyone gets 13 cards. The first to play them all wins the round.',
    'Drag your cards to where you want them, at any time. Selected cards move together. Sort puts them from low to high. Nobody else sees your order.',
    '3 is the lowest rank and 2 is the highest. Equal ranks go by suit: spades, clubs, diamonds, hearts.',
    'Play singles, pairs, triples, fours, straights of 3 or more, or 3 or more pairs in a row. 2s cannot be in a straight or a run of pairs.',
    'Beat the table with the same kind of set, the same size, and a higher top card. If you pass, you are out until the next trick.',
    'Three pairs in a row chop a single 2. Four of a kind chops one or two 2s and three pairs in a row. Four pairs in a row chop all of those, even out of turn.',
    'Before a trick that four pairs in a row could chop ends, each player who passed earlier and holds 8 or more cards gets one more turn, to chop with four pairs or pass, unless only one player is left in the round.',
    'Being chopped costs 1 point for a black 2, 2 for a red 2, 3 for three pairs, 4 for four of a kind or four pairs. Holding them at the end costs the same.',
    'Four players score +3, +1, −1, −3. Three score +2, 0, −2. Two score +1, −1. If someone wins before you play a card, you lose double.',
    'A straight from 3 to A, four 2s, five pairs in a row or any six pairs win at once.',
    'If time runs out, you pass, or play your lowest card when you lead.',
    settingsRule('every turn', 'before the first round and between rounds'),
    'The host starts the first round. The next ones are dealt 15 seconds after the last result, once there are two players and everyone but the host is ready. The host can deal sooner.',
  ],
  blackjack: [
    'Everyone starts with 1,000 chips and plays against the dealer.',
    'Bet 10 to 100 chips each round. If time runs out, you bet the minimum, or stand on your turn.',
    'Get closer to 21 than the dealer without going over. Hit takes a card, stand stops, double doubles your bet for exactly one more card.',
    'The dealer stands on 17. Blackjack pays 3 to 2.',
    'You are eliminated when you run out of chips. There is no limit on the number of rounds.',
    'With friends, the last player with chips wins the match. If the last players run out in the same round, the dealer wins.',
    'You can also play alone, for as long as you have chips. When you run out, the dealer wins.',
    'The host can end the match at any time, even when eliminated. With friends, the player with the most chips wins, and a tie is a draw. A match played alone then ends with your final chips and no winner.',
    'When a match ends during a round, because the host ends it or everyone else leaves, unfinished bets are returned first. A hand over 21 has already lost its bet.',
    `When someone arrives during a match, the host has ${REQUEST_SECONDS} seconds to accept them. They then play from the next round with 1,000 chips. Without a yes they watch until the match ends, or leave and join again to ask once more. Nobody who already played in the match gets new chips in it.`,
    settingsRule('every bet and every turn', MATCH_CHANGES),
    MATCH_DEAL,
  ],
  poker: [
    'Everyone starts with 1,000 chips. You get two cards of your own and share five on the table.',
    'Fold, check, call or raise before the flop and after the flop, turn and river. The best five cards win the pot.',
    'Blinds start at 5/10 and double every 5 rounds.',
    'If time runs out, you check when you can and fold when you cannot.',
    'You are eliminated when you run out of chips. The last player left wins the match.',
    settingsRule('every turn', MATCH_CHANGES),
    MATCH_DEAL,
  ],
  tictactoe: [
    'Two players take turns to put a mark on a board of 15×15 squares. Whoever goes first plays X.',
    'Five or more in a row win: across, down or diagonally. It does not matter whether the ends are blocked.',
    'If the board is full and nobody has a line, the round is a draw.',
    'A win gives 1 point. A draw gives none.',
    'You lose the round if your time runs out, if you give up, if you leave, or after 30 seconds without a connection.',
    'With a mouse, click a square to place your mark. On a touch screen, tap a square to see your mark there, then tap it again or press the button below the board.',
    'The host chooses who goes first: the host, the other player, or random, which is drawn again for every round.',
    `The host also chooses the response time: ${RESPONSE_TEXT}. The host can change both before the first round and between rounds. With no limit, a connected player is waited for however long it takes.`,
    ROUND_STARTS,
  ],
  battleship: [
    'Two players each hide five ships on their own sea of 10×10 squares: a carrier (5 squares), a battleship (4), a cruiser (3), a submarine (3) and a destroyer (2).',
    'Ships may not touch, not even diagonally. Ships that touch are red.',
    'Your ships start in random places. Drag a ship to move it and tap it to turn it. With a keyboard, use the arrow keys and Enter. “Random” places them all again.',
    `You both have ${PLACING_SECONDS} seconds to place your ships, whatever the response time. “Ready” locks your fleet. If time runs out, your ships stay where they are, but if some touch, all of them are placed at random.`,
    'Then you take turns to shoot at the other sea. Choose a square, then press it again or use the “Fire” button. A miss passes the turn. A hit lets you shoot again, unless the host has switched that off.',
    'You see a whole ship once you have sunk it. The squares around it are not marked, but no other ship can be there.',
    'If time runs out on your turn, a random shot is fired for you.',
    'Whoever sinks the whole other fleet first wins. A win gives 1 point.',
    'You lose the round if you give up, if you leave, or after 30 seconds without a connection. After the round you see both fleets.',
    'The host chooses who goes first once the ships are placed: the host, the other player, or random, which is drawn again for every round.',
    `The host also chooses whether a hit lets you shoot again, and the response time: ${RESPONSE_TEXT}. The host can change all three before the first round and between rounds. The response time covers every turn after the ships are placed.`,
    ROUND_STARTS,
  ],
};

export function Rules({ game }: { game: GameId }) {
  return <ul>{RULES[game].map((rule) => <li key={rule}>{rule}</li>)}</ul>;
}
