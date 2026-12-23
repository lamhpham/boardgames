import { rankOf, type Card } from './cards';
import { field, RuleError, START_CHIPS, type Table } from './table';

export const MIN_BET = 10;
export const MAX_BET = 100;

export function handTotal(cards: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    const rank = rankOf(card);
    if (rank === 11) {
      aces++;
      total += 11;
    } else if (rank === 12) total += 2;
    else total += Math.min(rank + 3, 10);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

const isNatural = (cards: Card[]) => cards.length === 2 && handTotal(cards) === 21;

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose';

/** What comes back to a player for a bet that was already taken from their chips. */
export function settle(hand: Card[], dealer: Card[], bet: number): { outcome: Outcome; payout: number } {
  const total = handTotal(hand);
  const dealerTotal = handTotal(dealer);
  if (isNatural(hand) && !isNatural(dealer)) return { outcome: 'blackjack', payout: bet + Math.floor(bet * 1.5) };
  if (total > 21 || (isNatural(dealer) && !isNatural(hand))) return { outcome: 'lose', payout: 0 };
  if (dealerTotal > 21 || total > dealerTotal) return { outcome: 'win', payout: bet * 2 };
  if (total === dealerTotal) return { outcome: 'push', payout: bet };
  return { outcome: 'lose', payout: 0 };
}

interface Seat {
  chips: number;
  bet: number;
  cards: Card[];
  done: boolean;
  out: boolean;
  result: { outcome: Outcome; net: number } | null;
}

const newSeat = (): Seat => ({ chips: START_CHIPS, bet: 0, cards: [], done: false, out: false, result: null });

/** How a match ended. "none" is a solo match that stopped before the dealer won. */
type MatchEnd = { kind: 'player'; winner: string } | { kind: 'draw' } | { kind: 'dealer' } | { kind: 'none' };
export type BlackjackResult = MatchEnd & { endedByHost: boolean };

export interface BlackjackView {
  game: 'blackjack';
  playing: boolean;
  matchActive: boolean;
  /** True while only one player has ever played in this match. */
  solo: boolean;
  phase: 'idle' | 'betting' | 'acting';
  round: number;
  turn: string | null;
  /** null is the dealer's face-down card. */
  dealer: (Card | null)[];
  dealerTotal: number | null;
  seats: (Omit<Seat, 'done'> & { id: string; total: number })[];
  bets: { min: number; max: number } | null;
  canDouble: boolean;
  final: BlackjackResult | null;
}

export class BlackjackTable implements Table<BlackjackView> {
  matchActive = false;
  step = 0;
  private phase: BlackjackView['phase'] = 'idle';
  private round = 0;
  private seats = new Map<string, Seat>();
  private dealer: Card[] = [];
  // One deck is enough: seven hands cannot use up its 380 points.
  private deck: Card[] = [];
  private turn: string | null = null;
  private final: BlackjackView['final'] = null;

  get playing() {
    return this.phase !== 'idle';
  }

  start(ids: string[], deck: Card[]) {
    if (!this.matchActive) {
      this.matchActive = true;
      this.final = null;
      this.round = 0;
      this.seats = new Map(ids.map((id) => [id, newSeat()]));
    }
    this.round++;
    this.deck = [...deck];
    this.dealer = [];
    this.seats.forEach((s) => Object.assign(s, { bet: 0, cards: [], done: false, result: null }));
    this.phase = 'betting';
    this.step++;
  }

  act(id: string, action: unknown) {
    const seat = this.seats.get(id);
    if (!this.playing || !seat || seat.out) throw new RuleError('You are not in this round.');
    const type = field(action, 'type');
    if (this.phase === 'betting') {
      if (type !== 'bet') throw new RuleError('Place a bet first.');
      return this.bet(seat, field(action, 'amount'));
    }
    if (this.turn !== id) throw new RuleError('It is not your turn.');
    if (type === 'hit') {
      seat.cards.push(this.draw());
      seat.done = handTotal(seat.cards) >= 21;
    } else if (type === 'stand') {
      seat.done = true;
    } else if (type === 'double') {
      if (!this.canDouble(seat)) throw new RuleError('You cannot double now.');
      seat.chips -= seat.bet;
      seat.bet *= 2;
      seat.cards.push(this.draw());
      seat.done = true;
    } else throw new RuleError('Unknown move.');
    this.nextTurn();
  }

  timeout() {
    if (this.phase === 'betting') {
      for (const [, seat] of this.active()) {
        if (seat.bet === 0) this.takeBet(seat, this.limits(seat).min);
      }
      this.deal();
    } else if (this.turn) this.act(this.turn, { type: 'stand' });
  }

  leave(id: string) {
    const seat = this.seats.get(id);
    if (!this.matchActive || !seat || seat.out) return;
    seat.out = true;
    seat.chips = 0;
    seat.bet = 0;
    if (this.active().length <= 1) {
      // The last player standing wins now, unless a hand over 21 took their last chips.
      this.returnBets();
      const [last] = this.active();
      if (last) this.finish({ kind: 'player', winner: last[0] });
      else this.finish({ kind: this.solo() ? 'none' : 'dealer' });
    } else if (this.phase === 'betting') this.dealWhenReady();
    else if (this.turn === id) this.nextTurn();
  }

  readonly lateArrivals = {
    /** Seats stay when players leave, so nobody gets new chips by coming back. */
    canAdd: (id: string) => this.matchActive && !this.seats.has(id),
    add: (id: string) => {
      if (this.playing || !this.lateArrivals.canAdd(id)) throw new RuleError('This player cannot join the match now.');
      this.seats.set(id, newSeat());
    },
  };

  endMatch() {
    if (!this.matchActive) throw new RuleError('No match is being played.');
    this.returnBets();
    const rest = this.active();
    const most = Math.max(...rest.map(([, s]) => s.chips));
    const leaders = rest.filter(([, s]) => s.chips === most);
    if (this.solo()) this.finish({ kind: 'none' }, true);
    else this.finish(leaders.length === 1 ? { kind: 'player', winner: leaders[0][0] } : { kind: 'draw' }, true);
  }

  view(viewer: string): BlackjackView {
    const own = this.seats.get(viewer);
    const hideHole = this.phase === 'acting';
    return {
      game: 'blackjack',
      playing: this.playing,
      matchActive: this.matchActive,
      solo: this.solo(),
      phase: this.phase,
      round: this.round,
      turn: this.turn,
      dealer: hideHole ? [this.dealer[0], null] : this.dealer,
      dealerTotal: this.dealer.length && !hideHole ? handTotal(this.dealer) : null,
      seats: [...this.seats].map(([id, { chips, bet, cards, out, result }]) => ({
        id, chips, bet, cards, out, result, total: handTotal(cards),
      })),
      bets: this.phase === 'betting' && own && !own.out && own.bet === 0 ? this.limits(own) : null,
      canDouble: this.turn === viewer && own !== undefined && this.canDouble(own),
      final: this.final,
    };
  }

  /** Seats stay when players leave, so they count everyone who has played. */
  private solo() {
    return this.seats.size === 1;
  }

  private active() {
    return [...this.seats].filter(([, s]) => !s.out);
  }

  private draw() {
    return this.deck.pop()!;
  }

  private limits(seat: Seat) {
    return { min: Math.min(MIN_BET, seat.chips), max: Math.min(MAX_BET, seat.chips) };
  }

  private canDouble(seat: Seat) {
    return seat.cards.length === 2 && seat.chips >= seat.bet;
  }

  private bet(seat: Seat, amount: unknown) {
    if (seat.bet > 0) throw new RuleError('You have already bet.');
    const { min, max } = this.limits(seat);
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < min || amount > max) {
      throw new RuleError('Bet between ' + min + ' and ' + max + ' chips.');
    }
    this.takeBet(seat, amount);
    this.dealWhenReady();
  }

  private takeBet(seat: Seat, amount: number) {
    seat.chips -= amount;
    seat.bet = amount;
  }

  private dealWhenReady() {
    if (this.active().every(([, s]) => s.bet > 0)) this.deal();
  }

  private deal() {
    for (const [, seat] of this.active()) {
      seat.cards = [this.draw(), this.draw()];
      seat.done = isNatural(seat.cards);
    }
    this.dealer = [this.draw(), this.draw()];
    this.phase = 'acting';
    if (isNatural(this.dealer)) this.payOut();
    else this.nextTurn();
  }

  private nextTurn() {
    this.step++;
    this.turn = this.active().find(([, s]) => !s.done)?.[0] ?? null;
    if (this.turn) return;
    if (this.active().some(([, s]) => handTotal(s.cards) <= 21 && !isNatural(s.cards))) {
      while (handTotal(this.dealer) < 17) this.dealer.push(this.draw());
    }
    this.payOut();
  }

  private payOut() {
    for (const [, seat] of this.active()) this.pay(seat);
    const rest = this.active();
    if (rest.length > 1 || (rest.length === 1 && this.solo())) this.endRound();
    else this.finish(rest.length ? { kind: 'player', winner: rest[0][0] } : { kind: 'dealer' });
  }

  private pay(seat: Seat) {
    const { outcome, payout } = settle(seat.cards, this.dealer, seat.bet);
    seat.chips += payout;
    seat.result = { outcome, net: payout - seat.bet };
    seat.out = seat.chips === 0;
  }

  /** Undoes the undecided bets of an unfinished round. Between rounds they are already settled. */
  private returnBets() {
    for (const [, seat] of this.active()) {
      // A hand over 21 has already lost.
      if (this.playing && handTotal(seat.cards) > 21) this.pay(seat);
      else if (this.playing) seat.chips += seat.bet;
      seat.bet = 0;
    }
  }

  private endRound() {
    this.phase = 'idle';
    this.turn = null;
    this.step++;
  }

  private finish(end: MatchEnd, endedByHost = false) {
    this.endRound();
    this.matchActive = false;
    this.final = { ...end, endedByHost };
  }
}
