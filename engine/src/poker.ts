import { rankOf, suitOf, type Card } from './cards';
import { field, RuleError, seatsAfter, START_CHIPS, type Table } from './table';

const HAND_NAMES = [
  'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush',
];
const valueOf = (card: Card) => (rankOf(card) === 12 ? 2 : rankOf(card) + 3);

function scoreFive(cards: Card[]): number {
  const counts = new Map<number, number>();
  cards.forEach((c) => counts.set(valueOf(c), (counts.get(valueOf(c)) ?? 0) + 1));
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let values = groups.map(([v]) => v);
  const shape = groups.map(([, n]) => n).join('');
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const wheel = values.join() === '14,5,4,3,2';
  const straight = values.length === 5 && (wheel || values[0] - values[4] === 4);
  if (wheel) values = [5];

  let category = 0;
  if (straight && flush) category = 8;
  else if (shape === '41') category = 7;
  else if (shape === '32') category = 6;
  else if (flush) category = 5;
  else if (straight) category = 4;
  else if (shape === '311') category = 3;
  else if (shape === '221') category = 2;
  else if (shape === '2111') category = 1;
  return [0, 1, 2, 3, 4].reduce((score, i) => score * 15 + (values[i] ?? 0), category);
}

/** Best five-card hand out of five to seven cards. A higher score wins. */
export function evaluate(cards: Card[]): { score: number; name: string } {
  const pick = (from: number, need: number): Card[][] =>
    need === 0 ? [[]] : cards.slice(from).flatMap((c, i) => pick(from + i + 1, need - 1).map((rest) => [c, ...rest]));
  const score = Math.max(...pick(0, 5).map(scoreFive));
  return { score, name: HAND_NAMES[Math.floor(score / 15 ** 5)] };
}

/** Splits what everyone paid into a main pot and side pots. Only "live" players can win. */
export function sidePots(paid: Map<string, number>, live: string[]): { amount: number; players: string[] }[] {
  const levels = [...new Set(live.map((id) => paid.get(id)!))].sort((a, b) => a - b);
  return levels.map((level, i) => {
    const from = levels[i - 1] ?? 0;
    // The last pot also takes anything a player who left had paid above every live player.
    const to = i === levels.length - 1 ? Infinity : level;
    const amount = [...paid.values()].reduce((sum, p) => sum + Math.max(0, Math.min(p, to) - from), 0);
    return { amount, players: live.filter((id) => paid.get(id)! >= level) };
  });
}

export function blindsFor(round: number) {
  const small = 5 * 2 ** Math.floor((round - 1) / 5);
  return { small, big: small * 2 };
}

interface Seat {
  chips: number;
  /** Chips put in on this street. */
  bet: number;
  /** Chips put in during the whole round. */
  paid: number;
  cards: Card[];
  folded: boolean;
  out: boolean;
}

export interface PokerView {
  game: 'poker';
  playing: boolean;
  matchActive: boolean;
  round: number;
  blinds: { small: number; big: number };
  turn: string | null;
  button: string | null;
  board: Card[];
  pot: number;
  /** cards is null while they are hidden from the viewer. */
  seats: { id: string; chips: number; bet: number; folded: boolean; out: boolean; cards: Card[] | null }[];
  options: { toCall: number; raise: { min: number; max: number } | null } | null;
  results: { id: string; won: number; hand: string }[] | null;
  final: { winner: string } | null;
}

export class PokerTable implements Table<PokerView> {
  playing = false;
  matchActive = false;
  step = 0;
  private round = 0;
  private seats = new Map<string, Seat>();
  private deck: Card[] = [];
  private board: Card[] = [];
  private button: string | null = null;
  private lastBig: string | null = null;
  private turn: string | null = null;
  private current = 0;
  private minRaise = 0;
  /** Players who have acted since the last full raise. */
  private acted = new Set<string>();
  private shown = false;
  private results: PokerView['results'] = null;
  private final: PokerView['final'] = null;

  start(ids: string[], deck: Card[]) {
    if (!this.matchActive) {
      this.matchActive = true;
      this.final = null;
      this.round = 0;
      this.button = this.lastBig = null;
      this.seats = new Map(
        ids.map((id) => [id, { chips: START_CHIPS, bet: 0, paid: 0, cards: [], folded: false, out: false }]),
      );
    }
    this.round++;
    this.playing = true;
    this.shown = false;
    this.results = null;
    this.deck = [...deck];
    this.board = [];
    this.seats.forEach((s) => Object.assign(s, { bet: 0, paid: 0, folded: s.out, cards: s.out ? [] : [this.draw(), this.draw()] }));

    const next = (from: string) => seatsAfter([...this.seats.keys()], from).find((id) => !this.seat(id).out)!;
    this.button = this.button ? next(this.button) : this.live()[0];
    const headsUp = this.live().length === 2;
    // Nobody posts the big blind twice in a row when play drops to two.
    if (headsUp && next(this.button) === this.lastBig) this.button = this.lastBig;
    const small = headsUp ? this.button : next(this.button);
    const big = next(small);
    this.lastBig = big;
    const blinds = blindsFor(this.round);
    this.pay(small, blinds.small);
    this.pay(big, blinds.big);
    this.current = this.minRaise = blinds.big;
    this.acted.clear();
    this.advance(big);
  }

  act(id: string, action: unknown) {
    const seat = this.seats.get(id);
    if (!this.playing || !seat || seat.folded) throw new RuleError('You are not in this round.');
    if (this.turn !== id) throw new RuleError('It is not your turn.');
    const type = field(action, 'type');
    const { toCall, raise } = this.options(id);
    if (type === 'fold') {
      seat.folded = true;
    } else if (type === 'check') {
      if (toCall > 0) throw new RuleError('You must call, raise or fold.');
    } else if (type === 'call') {
      if (toCall === 0) throw new RuleError('There is nothing to call.');
      this.pay(id, toCall);
    } else if (type === 'raise') {
      const to = field(action, 'to');
      if (!raise) throw new RuleError('You cannot raise now.');
      if (typeof to !== 'number' || !Number.isInteger(to) || to < raise.min || to > raise.max) {
        throw new RuleError('Raise to between ' + raise.min + ' and ' + raise.max + ' chips.');
      }
      // An all-in below the minimum raise does not let earlier players raise again.
      if (to - this.current >= this.minRaise) {
        this.minRaise = to - this.current;
        this.acted.clear();
      }
      this.current = to;
      this.pay(id, to - seat.bet);
    } else throw new RuleError('Unknown move.');
    this.acted.add(id);
    this.advance(id);
  }

  timeout() {
    if (!this.turn) return;
    this.act(this.turn, { type: this.options(this.turn).toCall > 0 ? 'fold' : 'check' });
  }

  leave(id: string) {
    const seat = this.seats.get(id);
    if (!this.matchActive || !seat || seat.out) return;
    seat.out = true;
    seat.chips = 0;
    if (!this.playing) return this.checkEnd();
    if (seat.folded) return;
    seat.folded = true;
    if (this.turn === id || this.live().length === 1) this.advance(id);
  }

  view(viewer: string): PokerView {
    return {
      game: 'poker',
      playing: this.playing,
      matchActive: this.matchActive,
      round: this.round,
      blinds: blindsFor(Math.max(1, this.round)),
      turn: this.turn,
      button: this.button,
      board: this.board,
      pot: [...this.seats.values()].reduce((sum, s) => sum + s.paid, 0),
      seats: [...this.seats].map(([id, s]) => ({
        id, chips: s.chips, bet: s.bet, folded: s.folded, out: s.out,
        cards: id === viewer || (this.shown && !s.folded) ? s.cards : null,
      })),
      options: this.turn === viewer ? this.options(viewer) : null,
      results: this.results,
      final: this.final,
    };
  }

  private seat(id: string) {
    return this.seats.get(id)!;
  }

  private draw() {
    return this.deck.pop()!;
  }

  private live() {
    return [...this.seats].filter(([, s]) => !s.folded).map(([id]) => id);
  }

  private pay(id: string, amount: number) {
    const seat = this.seat(id);
    const chips = Math.min(amount, seat.chips);
    seat.chips -= chips;
    seat.bet += chips;
    seat.paid += chips;
  }

  private options(id: string) {
    const seat = this.seat(id);
    const toCall = Math.min(seat.chips, this.current - seat.bet);
    const max = seat.bet + seat.chips;
    const someoneCanAnswer = this.live().some((other) => other !== id && this.seat(other).chips > 0);
    // Several short all-ins can add up to a full raise, which lets an earlier player raise again.
    const mayReopen = !this.acted.has(id) || this.current - seat.bet >= this.minRaise;
    const canRaise = max > this.current && mayReopen && someoneCanAnswer;
    return { toCall, raise: canRaise ? { min: Math.min(this.current + this.minRaise, max), max } : null };
  }

  private advance(from: string) {
    const live = this.live();
    if (live.length === 1) return this.finish([{ amount: this.total(), players: live }], false);

    const withChips = live.filter((id) => this.seat(id).chips > 0);
    const mustAct = (id: string) => {
      const { chips, bet } = this.seat(id);
      if (chips === 0) return false;
      if (withChips.length === 1 && live.every((other) => this.seat(other).bet <= bet)) return false;
      return bet < this.current || !this.acted.has(id);
    };
    const next = seatsAfter([...this.seats.keys()], from).find((id) => live.includes(id) && mustAct(id));
    if (next) {
      this.turn = next;
      this.step++;
      return;
    }
    if (this.board.length === 5) {
      // What nobody could call goes back: it was never at risk.
      const [top, second] = [...this.seats.values()].sort((a, b) => b.paid - a.paid);
      if (!top.folded) {
        top.chips += top.paid - second.paid;
        top.paid = second.paid;
      }
      const paid = new Map([...this.seats].map(([id, s]) => [id, s.paid]));
      return this.finish(sidePots(paid, live), true);
    }
    this.seats.forEach((s) => (s.bet = 0));
    this.current = 0;
    this.minRaise = blindsFor(this.round).big;
    this.acted.clear();
    for (let i = this.board.length === 0 ? 3 : 1; i > 0; i--) this.board.push(this.draw());
    this.advance(this.button!);
  }

  private total() {
    return [...this.seats.values()].reduce((sum, s) => sum + s.paid, 0);
  }

  private finish(pots: { amount: number; players: string[] }[], showdown: boolean) {
    const hands = new Map(
      this.live().map((id) => [id, showdown ? evaluate([...this.seat(id).cards, ...this.board]) : { score: 0, name: '' }]),
    );
    const won = new Map<string, number>();
    for (const { amount, players } of pots) {
      const best = Math.max(...players.map((id) => hands.get(id)!.score));
      const winners = seatsAfter([...this.seats.keys()], this.button!).filter(
        (id) => players.includes(id) && hands.get(id)!.score === best,
      );
      const share = Math.floor(amount / winners.length);
      winners.forEach((id, i) => won.set(id, (won.get(id) ?? 0) + share + (i < amount % winners.length ? 1 : 0)));
    }
    won.forEach((amount, id) => (this.seat(id).chips += amount));
    this.results = [...won].map(([id, amount]) => ({ id, won: amount, hand: hands.get(id)!.name }));
    this.shown = showdown;
    this.playing = false;
    this.turn = null;
    this.step++;
    this.seats.forEach((s) => (s.out = s.chips === 0));
    this.checkEnd();
  }

  private checkEnd() {
    const rest = [...this.seats].filter(([, s]) => !s.out);
    if (rest.length > 1) return;
    this.matchActive = false;
    this.final = { winner: rest[0][0] };
  }
}
