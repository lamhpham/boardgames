import { DECK, parseCards as c, type Card } from './cards';
import { beats, classify, heldPenalty, isInstantWin, TienLenTable } from './tienLen';

const combo = (text: string) => classify(c(text))!;

/** Builds a deck that deals the given hands, filled up to 13 cards. */
function deckFor(...hands: string[]): Card[] {
  const wanted = hands.map(c);
  const used = new Set(wanted.flat());
  const spare = DECK.filter((card) => !used.has(card));
  return [...wanted.flatMap((h) => [...h, ...spare.splice(0, 13 - h.length)]), ...spare];
}

const LOW = '3♠ 4♣ 5♣ 6♦ 7♦ 9♠ 9♣ 10♠ J♣ J♦ K♠ A♠ 2♠';
const PLAIN = '3♣ 4♦ 5♦ 6♠ 8♣ 8♦ 9♥ 10♣ Q♣ Q♦ K♣ A♣ 2♥';

const THIRD = '3♦ 3♥ 4♥ 5♥ 6♥ 7♥ 8♥ 9♦ 10♥ J♥ K♦ K♥ A♥';

function started(...hands: string[]) {
  const table = new TienLenTable();
  const ids = ['a', 'b', 'c', 'd'].slice(0, hands.length);
  table.start(ids, deckFor(...hands));
  const play = (id: string, text: string) => table.act(id, { type: 'play', cards: c(text) });
  const pass = (id: string) => table.act(id, { type: 'pass' });
  return { table, play, pass, view: () => table.view('a') };
}

test.each([
  ['3♠', 'single'], ['3♠ 3♥', 'pair'], ['3♠ 3♥ 3♦', 'triple'], ['3♠ 3♥ 3♦ 3♣', 'quad'],
  ['Q♠ K♥ A♦', 'straight'], ['3♠ 3♥ 4♦ 4♣ 5♠ 5♣', 'pairRun'],
])('%s is a %s', (cards, type) => expect(combo(cards).type).toBe(type));

test.each(['3♠ 4♠', 'K♠ A♠ 2♠', '3♠ 3♥ 4♠ 4♥', 'K♠ K♥ A♠ A♥ 2♠ 2♥', '3♠ 3♥ 4♠'])('%s is not a set', (cards) =>
  expect(classify(c(cards))).toBeNull());

test.each([
  ['3♥', '3♠', true], ['3♠', '3♥', false], ['4♠ 4♣', '3♦ 3♥', true], ['4♠ 5♠ 6♠', '3♠ 4♣ 5♣ 6♣', false],
  ['3♠ 3♣ 3♦ 3♥', '2♥', true], ['3♠ 3♣ 3♦ 3♥', '2♦ 2♥', true], ['3♠ 3♣ 3♦ 3♥', 'A♥', false],
  ['3♠ 3♣ 4♠ 4♣ 5♠ 5♣', '2♥', true], ['3♠ 3♣ 4♠ 4♣ 5♠ 5♣', '2♦ 2♥', false],
  ['7♠ 7♣ 7♦ 7♥', '3♠ 3♣ 4♠ 4♣ 5♠ 5♣', true],
  ['3♠ 3♣ 4♠ 4♣ 5♠ 5♣ 6♠ 6♣', '7♠ 7♣ 7♦ 7♥', true], ['3♠ 3♣ 4♠ 4♣ 5♠ 5♣ 6♠ 6♣', '2♦ 2♥', true],
])('%s over %s: %s', (a, b, expected) => expect(beats(combo(a), combo(b))).toBe(expected));

test('instant wins', () => {
  expect(isInstantWin(c('3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠ K♠ A♠ A♥'))).toBe(true);
  expect(isInstantWin(c('2♠ 2♣ 2♦ 2♥ 3♠ 4♠ 5♠ 7♠ 8♠ 9♠ J♠ Q♠ K♠'))).toBe(true);
  expect(isInstantWin(c('3♠ 3♣ 4♠ 4♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 9♠ J♠ K♠'))).toBe(true);
  expect(isInstantWin(c('3♠ 3♣ 5♠ 5♣ 7♠ 7♣ 9♠ 9♣ J♠ J♣ 2♠ 2♣ K♠'))).toBe(true);
  expect(isInstantWin(c(LOW))).toBe(false);
});

test('an instant win ends the round at the deal', () => {
  const { view } = started(PLAIN, '3♠ 3♦ 3♥ 4♠ 4♣ 5♠ 5♣ 6♣ 6♦ 7♠ 7♣ 9♠ J♠');
  expect(view().playing).toBe(false);
  expect(view().results!.map((r) => [r.id, r.delta])).toEqual([['b', 1], ['a', -1]]);
});

test('an unsorted Hand that wins at once still does', () => {
  const { view } = started(PLAIN, '7♠ 3♦ J♠ 5♣ 4♠ 6♦ 3♠ 9♠ 6♣ 4♣ 7♣ 3♥ 5♠');
  expect(view().results!.map((r) => [r.id, r.note])).toEqual([['b', 'Instant win'], ['a', '']]);
});

test('the results show the cards that are left from low to high', () => {
  const { table, view } = started(MIXED_PLAIN, MIXED_LOW);
  table.leave('b');
  expect(view().results!.map((r) => r.cards)).toEqual([c(PLAIN), c(LOW)]);
});

test('held penalty counts 2s, quads and pair runs once', () => {
  expect(heldPenalty(c('2♠ 2♥ 5♠'))).toBe(3);
  expect(heldPenalty(c('5♠ 5♣ 5♦ 5♥'))).toBe(4);
  expect(heldPenalty(c('5♠ 5♣ 6♠ 6♣ 7♠ 7♣'))).toBe(3);
  expect(heldPenalty(c('5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣'))).toBe(4);
});

test('lowest card opens and must be played', () => {
  const { table, play, pass, view } = started(PLAIN, LOW);
  expect(view().turn).toBe('b');
  expect(table.view('b').mustPlay).toBe(0);
  expect(view().mustPlay).toBeNull();
  expect(() => play('b', '4♣')).toThrow('lowest card');
  expect(() => pass('b')).toThrow('must play');
  expect(() => play('a', '3♣')).toThrow('not your turn');
  play('b', '3♠');
  expect(() => play('a', '3♠')).toThrow('not in your hand');
  play('a', '3♣');
  expect(() => play('b', '9♠ 9♣')).toThrow('does not beat');
});

const MIXED_LOW = '9♠ 2♠ 5♣ J♦ 3♠ 7♦ K♠ 4♣ 10♠ 6♦ A♠ 9♣ J♣';
const MIXED_PLAIN = '8♦ 2♥ Q♣ 3♣ 9♥ K♣ 4♦ 6♠ A♣ 5♦ 10♣ 8♣ Q♦';

test('a Hand has the order in which it was dealt, and keeps it when cards are played', () => {
  const { table, play } = started(MIXED_PLAIN, MIXED_LOW);
  expect(table.view('a').hand).toEqual(c(MIXED_PLAIN));
  expect(table.view('b').hand).toEqual(c(MIXED_LOW));
  play('b', '3♠');
  play('a', '4♦');
  expect(table.view('a').hand).toEqual(c('8♦ 2♥ Q♣ 3♣ 9♥ K♣ 6♠ A♣ 5♦ 10♣ 8♣ Q♦'));
  expect(table.view('b').hand).toEqual(c('9♠ 2♠ 5♣ J♦ 7♦ K♠ 4♣ 10♠ 6♦ A♠ 9♣ J♣'));
});

test('the lowest card opens and must be played, wherever it is in the Hand', () => {
  const { table, play, view } = started(MIXED_PLAIN, MIXED_LOW);
  expect(view().turn).toBe('b');
  expect(table.view('b').mustPlay).toBe(0);
  expect(() => play('b', '9♠')).toThrow('lowest card');
  play('b', '3♠');
  expect(view().turn).toBe('a');
});

test('bad input is rejected without changing the round', () => {
  const { table } = started(PLAIN, LOW);
  for (const action of [null, 5, {}, { type: 'play' }, { type: 'play', cards: 'x' }, { type: 'play', cards: [0, 0] }, { type: 'play', cards: [] }]) {
    expect(() => table.act('b', action)).toThrow();
  }
  expect(table.view('b').hand).toHaveLength(13);
});

test('a passed player stays out until the trick ends, then the last player leads', () => {
  const { play, pass, view } = started(LOW, PLAIN, THIRD);
  play('a', '3♠');
  play('b', '3♣');
  pass('c');
  play('a', '4♣');
  play('b', '4♦');
  expect(view().turn).toBe('a');
  pass('a');
  expect(view()).toMatchObject({ turn: 'b', trick: null });
});

test('the clock passes, or leads the lowest card', () => {
  const { table, view } = started(LOW, PLAIN);
  table.timeout();
  expect(view().trick!.cards).toEqual(c('3♠'));
  table.timeout();
  expect(view()).toMatchObject({ turn: 'a', trick: null });
});

test('the clock leads the lowest card, wherever it is in the Hand', () => {
  const { table, view } = started(MIXED_LOW, MIXED_PLAIN);
  table.timeout();
  expect(view().trick!.cards).toEqual(c('3♠'));
  table.timeout();
  table.timeout();
  expect(view().trick).toEqual({ cards: c('4♣'), by: 'a' });
});

/** a chops b's red 2, then wins the round some tricks later. */
function choppedRound() {
  const bomber = '3♠ 7♠ 7♣ 7♦ 7♥ 9♠ 10♠ J♣ Q♠ K♠ K♦ A♠ A♦';
  const round = started(bomber, PLAIN);
  const { play, pass } = round;
  play('a', '3♠');
  play('b', '2♥');
  play('a', '7♠ 7♣ 7♦ 7♥');
  pass('b');
  for (const card of ['9♠', '10♠', 'J♣', 'Q♠']) {
    play('a', card);
    pass('b');
  }
  play('a', 'K♠ K♦');
  pass('b');
  play('a', 'A♠ A♦');
  return round;
}

test('chopping a red 2 pays two points, and the result says who was chopped', () => {
  const { table, view } = choppedRound();
  expect(view().playing).toBe(false);
  expect(view().results!.map((r) => [r.id, r.delta])).toEqual([['a', 3], ['b', -3]]);
  expect(view().results!.map((r) => r.note)).toEqual(['', 'Was chopped']);
  table.leave('b');
  expect(view().points).toEqual({ a: 3 });
});

test('the chop note is gone in the next round', () => {
  const { table, view } = choppedRound();
  table.start(['a', 'b'], deckFor(LOW, PLAIN));
  table.leave('b');
  expect(view().results!.map((r) => r.note)).toEqual(['', 'Left']);
});

test('only the last player in a chain of chops pays and gets the note', () => {
  const { table, play, pass, view } = started(
    '3♠ 3♦ 4♠ 4♣ 10♠ 10♣ J♠ J♣ Q♠ K♠ A♠ 2♠ 2♦',
    '3♣ 4♥ 6♥ 9♠ 9♣ 9♦ 9♥ 10♦ J♥ Q♦ Q♥ K♦ A♦',
    '3♥ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣ 10♥ Q♣ K♣ A♣',
  );
  play('a', '3♠');
  play('b', '4♥');
  pass('c');
  play('a', '2♦');
  play('b', '9♠ 9♣ 9♦ 9♥');
  play('c', '5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣');
  table.leave('a');
  table.leave('b');
  // Places give +2, -2, -2. b also pays c 2 for the red 2 and 4 for the four of a kind.
  expect(view().results!.map((r) => [r.id, r.delta, r.note])).toEqual([['c', 8, ''], ['a', -2, 'Left'], ['b', -8, 'Left, Was chopped']]);
});

test('a player who never played is last at double', () => {
  const { table, view } = started('3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠ K♠ K♣ K♦', '3♣ 4♦ 5♦ 6♦ 8♣ 8♦ 9♥ 10♣ Q♣ Q♦ A♥ A♣ J♥');
  table.act('a', { type: 'play', cards: c('3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠') });
  table.act('b', { type: 'pass' });
  table.act('a', { type: 'play', cards: c('K♠ K♣ K♦') });
  expect(view().results!.map((r) => r.delta)).toEqual([1, -2]);
});

test('four pairs in a row chop out of turn, even after passing', () => {
  const chopper = '3♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣ 10♣ Q♣ K♣ A♣';
  const { play, pass, view } = started('3♠ 4♠ 4♣ 9♠ 9♣ 10♠ J♠ J♣ Q♠ K♠ A♠ 2♠ 2♦', chopper, THIRD);
  play('a', '3♠');
  pass('b');
  pass('c');
  play('a', '2♦');
  pass('b');
  expect(view().turn).toBe('c');
  play('b', '5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣');
  expect(view()).toMatchObject({ turn: 'c', trick: { by: 'b' } });
});

test('a passed four pairs in a row gets a turn to chop before the trick closes', () => {
  const { table, play, pass, view } = started(
    '3♠ 3♦ 4♥ 5♥ 6♥ 7♥ 8♥ 9♥ 10♥ J♥ K♠ K♣ A♠',
    '3♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣ 10♣ J♣ Q♣ A♣',
    '4♠ 4♣ 9♠ 9♣ 9♦ 10♠ J♠ Q♠ Q♦ K♦ A♦ 2♠ 2♥',
  );
  play('a', '3♠');
  play('b', '3♣');
  play('c', '4♠');
  pass('a');
  pass('b');
  play('c', '4♣');
  for (const cards of ['K♠', '4♥ 5♥ 6♥ 7♥ 8♥ 9♥ 10♥ J♥', '3♦', 'K♣']) {
    play('a', cards);
    pass('b');
    pass('c');
  }
  play('a', 'A♠');
  pass('b');
  play('c', '2♥');
  expect(view()).toMatchObject({ turn: 'b', trick: { by: 'c' } });
  play('b', '5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣');
  pass('c');
  play('b', '10♣ J♣ Q♣');
  pass('c');
  play('b', 'A♣');
  expect(table.playing).toBe(false);
  // Places give +2, 0, -2. c also pays b 2 for the red 2, and a 1 for the black 2 still held.
  expect(view().results!.map((r) => [r.id, r.delta])).toEqual([['a', 3], ['b', 2], ['c', -5]]);
  expect(view().results!.map((r) => r.note)).toEqual(['', '', 'Held 2s or bombs, Was chopped']);
});

const RUN = '5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣';

/** b holds four pairs in a row. */
const fourPlayers = () =>
  started(
    '3♠ 4♠ 4♣ 9♠ 9♣ 10♠ J♠ J♣ Q♠ K♠ A♠ 2♠ 2♦',
    '3♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣ 10♣ Q♣ K♣ A♣',
    '3♦ 3♥ 4♦ 5♦ 5♥ 6♦ 7♦ 8♥ 9♥ 10♥ J♥ Q♦ Q♥',
    '4♥ 6♥ 7♥ 8♦ 9♦ 10♦ J♦ K♦ K♥ A♦ A♥ 2♣ 2♥',
  );

/** b and c passed early, d played a red 2 and a passed on it. */
function lateChop() {
  const round = fourPlayers();
  round.play('a', '3♠');
  round.pass('b');
  round.pass('c');
  round.play('d', '2♥');
  expect(round.view().chopOnly).toBe(false);
  round.pass('a');
  return round;
}

test('a late turn allows only a chop or a pass, and goes to each passed player once', () => {
  const { play, pass, view } = lateChop();
  expect(view()).toMatchObject({ turn: 'b', chopOnly: true });
  expect(() => play('b', '10♣')).toThrow('four pairs in a row');
  pass('b');
  expect(view()).toMatchObject({ turn: 'c', chopOnly: true });
  pass('c');
  expect(view()).toMatchObject({ turn: 'd', trick: null, chopOnly: false });
});

test('a late chop is a new top play, so the players who passed before are asked about it', () => {
  const { play, pass, view } = lateChop();
  play('b', RUN);
  expect(view()).toMatchObject({ turn: 'd', chopOnly: false });
  pass('d');
  expect(view()).toMatchObject({ turn: 'a', chopOnly: true });
  pass('a');
  expect(view()).toMatchObject({ turn: 'c', chopOnly: true });
  pass('c');
  expect(view()).toMatchObject({ turn: 'b', trick: null });
});

test('running out of time or leaving on a late turn hands it on', () => {
  const { table, view } = lateChop();
  table.leave('b');
  expect(view()).toMatchObject({ turn: 'c', chopOnly: true });
  table.timeout();
  expect(view()).toMatchObject({ turn: 'd', trick: null });
});

test('a player with fewer than 8 cards gets no late turn', () => {
  const { play, pass, view } = fourPlayers();
  play('a', '3♠');
  pass('b');
  play('c', 'Q♥');
  pass('d');
  pass('a');
  play('c', '5♦ 6♦ 7♦ 8♥ 9♥ 10♥ J♥');
  pass('d');
  pass('a');
  pass('b');
  play('c', '3♦');
  play('d', '4♥');
  play('a', '10♠');
  pass('b');
  pass('c');
  play('d', '2♥');
  pass('a');
  expect(view().turn).toBe('b');
  pass('b');
  expect(view()).toMatchObject({ turn: 'd', trick: null });
});

test('a play that leaves one player ends the round at once, with no late chop', () => {
  const { play, pass, view } = started(
    '3♠ 4♥ 5♥ 6♥ 7♥ 8♥ 9♠ 9♥ 10♥ J♥ K♠ K♥ A♥',
    '3♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣ 9♣ 10♣ Q♣ A♣',
    '4♠ 4♦ 5♦ 6♦ 7♦ 8♦ 9♦ 10♦ J♦ Q♦ K♦ A♦ 2♥',
  );
  play('a', '3♠');
  play('b', '3♣');
  play('c', '4♠');
  pass('a');
  pass('b');
  play('c', '4♦ 5♦ 6♦ 7♦ 8♦ 9♦ 10♦ J♦ Q♦ K♦');
  pass('a');
  pass('b');
  play('c', 'A♦');
  play('a', 'A♥');
  pass('b');
  pass('c');
  for (const cards of ['4♥ 5♥ 6♥ 7♥ 8♥ 9♥ 10♥ J♥', 'K♠ K♥']) {
    play('a', cards);
    pass('b');
    pass('c');
  }
  play('a', '9♠');
  pass('b');
  play('c', '2♥');
  expect(view()).toMatchObject({ playing: false, turn: null });
  // Places give +2, 0, -2. b also pays a 4 for the four pairs still held.
  expect(view().results!.map((r) => [r.id, r.delta])).toEqual([['a', 6], ['c', 0], ['b', -6]]);
});

test('leaving counts as last and hands the turn on', () => {
  const { table, view } = started(LOW, PLAIN, THIRD);
  table.leave('a');
  expect(view().turn).toBe('b');
  table.leave('b');
  expect(view().playing).toBe(false);
  expect(view().results!.map((r) => [r.id, r.delta])).toEqual([['c', 2], ['a', -2], ['b', -2]]);
});

test('a leaver is placed behind a player who never played', () => {
  const { table, play, pass, view } = started('3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠ K♠ K♣ K♦', PLAIN.replace('K♣', 'J♥'), '3♦ 3♥ 4♥ 5♥ 6♥ 7♥ 8♥ 9♦ 10♥ J♦ K♥ A♦ A♥');
  table.leave('b');
  play('a', '3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠');
  pass('c');
  play('a', 'K♠ K♣ K♦');
  expect(view().results!.map((r) => [r.id, r.place, r.delta])).toEqual([['a', 1, 2], ['c', 2, -4], ['b', 3, -2]]);
});

test('a player who left and came back only watches the round', () => {
  const { table, view } = started(LOW, PLAIN, THIRD);
  table.leave('a');
  expect(view().hand).toEqual([]);
  expect(view().seats.map((s) => s.left)).toEqual([true, false, false]);
  expect(table.view('b').hand).toHaveLength(13);
});

test('a player who finishes first is out but has not left', () => {
  const { play, pass, view } = started(
    '3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠ K♠ K♣ K♦',
    '3♣ 4♦ 5♦ 6♦ 8♣ 8♦ 9♥ 10♣ J♥ Q♣ Q♦ A♣ A♥',
    '3♦ 3♥ 4♥ 5♥ 6♥ 7♥ 8♥ 9♦ 10♥ J♦ K♥ A♦ 2♥',
  );
  play('a', '3♠');
  play('b', '4♦');
  play('c', '5♥');
  pass('a');
  pass('b');
  play('c', '3♦');
  for (const cards of ['K♠', '4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠']) {
    play('a', cards);
    pass('b');
    pass('c');
  }
  play('a', 'K♣ K♦');
  expect(view().playing).toBe(true);
  expect(view().seats[0]).toMatchObject({ out: true, left: false });
});

test('random rounds always finish', () => {
  for (let round = 0; round < 300; round++) {
    const ids = ['a', 'b', 'c', 'd'].slice(0, 2 + (round % 3));
    const deck = [...DECK].sort(() => Math.random() - 0.5);
    const table = new TienLenTable();
    table.start(ids, deck);
    for (let i = 0; table.playing; i++) {
      if (i > 1000) throw new Error('Round never ends');
      const turn = table.view('a').turn!;
      const hand = table.view(turn).hand;
      const card = hand[Math.floor(Math.random() * hand.length)];
      try {
        table.act(turn, { type: 'play', cards: [card] });
      } catch {
        table.timeout();
      }
    }
    expect(table.view('a').results).toHaveLength(ids.length);
  }
});
