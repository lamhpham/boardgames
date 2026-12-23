import { isRed, parseCards, rankOf, type Card } from './cards';
import { field, RuleError, seatsAfter, type Table } from './table';

const TWO = 12;
const PLACE_POINTS: Record<number, number[]> = { 2: [1, -1], 3: [2, 0, -2], 4: [3, 1, -1, -3] };

export interface Combo {
  type: 'single' | 'pair' | 'triple' | 'quad' | 'straight' | 'pairRun';
  size: number;
  high: Card;
}

export function classify(cards: Card[]): Combo | null {
  const sorted = [...cards].sort((a, b) => a - b);
  const size = sorted.length;
  if (size === 0) return null;
  const ranks = sorted.map(rankOf);
  const high = sorted[size - 1];
  if (ranks.every((r) => r === ranks[0])) {
    return { type: (['single', 'pair', 'triple', 'quad'] as const)[size - 1], size, high };
  }
  if (rankOf(high) === TWO) return null;
  if (size >= 3 && ranks.every((r, i) => r === ranks[0] + i)) return { type: 'straight', size, high };
  if (size >= 6 && size % 2 === 0 && ranks.every((r, i) => r === ranks[0] + (i >> 1))) {
    return { type: 'pairRun', size, high };
  }
  return null;
}

const isTwos = (c: Combo) => rankOf(c.high) === TWO && c.size <= 2;
const isBomb = (c: Combo) => c.type === 'quad' || c.type === 'pairRun';

export function beats(a: Combo, b: Combo): boolean {
  if (a.type === b.type && a.size === b.size) return a.high > b.high;
  if (a.type === 'quad') return isTwos(b) || (b.type === 'pairRun' && b.size === 6);
  if (a.type === 'pairRun' && a.size === 6) return isTwos(b) && b.size === 1;
  if (a.type === 'pairRun' && a.size === 8) return isTwos(b) || b.type === 'quad' || (b.type === 'pairRun' && b.size === 6);
  return false;
}

const TOP_FOUR_PAIRS = classify(parseCards('J♦ J♥ Q♦ Q♥ K♦ K♥ A♦ A♥'))!;

const twosValue = (cards: Card[]) =>
  cards.filter((c) => rankOf(c) === TWO).reduce((sum, c) => sum + (isRed(c) ? 2 : 1), 0);

/** True for four pairs in a row that beat the cards on the table. */
export function isFourPairChop(cards: Card[], table: Card[]): boolean {
  const combo = classify(cards);
  const top = classify(table);
  return combo?.type === 'pairRun' && combo.size === 8 && top !== null && beats(combo, top);
}

function chopValue(cards: Card[], combo: Combo): number {
  if (combo.type === 'quad') return 4;
  if (combo.type === 'pairRun') return combo.size === 6 ? 3 : 4;
  return twosValue(cards);
}

function rankCounts(hand: Card[]): number[] {
  const counts = new Array<number>(13).fill(0);
  hand.forEach((c) => counts[rankOf(c)]++);
  return counts;
}

/** Lengths of the consecutive-pair runs below 2. */
function pairRuns(counts: number[]): number[] {
  const runs = [0];
  counts.slice(0, TWO).forEach((n) => (n >= 2 ? runs[runs.length - 1]++ : runs.push(0)));
  return runs;
}

export function isInstantWin(hand: Card[]): boolean {
  const counts = rankCounts(hand);
  return (
    counts[TWO] === 4 ||
    counts.slice(0, TWO).every((n) => n > 0) ||
    pairRuns(counts).some((n) => n >= 5) ||
    counts.reduce((pairs, n) => pairs + (n >> 1), 0) >= 6
  );
}

/** Penalty for 2s, quads and pair runs still held at the end. A quad is not counted again inside a run. */
export function heldPenalty(hand: Card[]): number {
  const counts = rankCounts(hand);
  const quads = counts.slice(0, TWO).filter((n) => n === 4).length;
  const runs = pairRuns(counts.map((n) => (n === 4 ? 0 : n)));
  return twosValue(hand) + quads * 4 + runs.reduce((sum, n) => sum + (n >= 4 ? 4 : n === 3 ? 3 : 0), 0);
}

export interface TienLenResult {
  id: string;
  place: number;
  delta: number;
  note: string;
  cards: Card[];
}

export interface TienLenView {
  game: 'tienlen';
  playing: boolean;
  round: number;
  turn: string | null;
  hand: Card[];
  seats: { id: string; cards: number; passed: boolean; out: boolean; left: boolean }[];
  trick: { cards: Card[]; by: string } | null;
  /** The player on turn has passed, and may only chop with four pairs in a row or pass again. */
  chopOnly: boolean;
  /** Set only for the player who must open with this card. */
  mustPlay: Card | null;
  points: Record<string, number>;
  results: TienLenResult[] | null;
}

export class TienLenTable implements Table<TienLenView> {
  playing = false;
  readonly matchActive = false;
  step = 0;
  private round = 0;
  private order: string[] = [];
  private hands = new Map<string, Card[]>();
  private points = new Map<string, number>();
  private delta = new Map<string, number>();
  private passed = new Set<string>();
  /** Passed on the exact cards now on top, so not asked again about them. */
  private declined = new Set<string>();
  private hasPlayed = new Set<string>();
  /** No longer taking turns: finished, frozen or gone. */
  private out = new Set<string>();
  private finished: string[] = [];
  private frozen: string[] = [];
  private leavers: string[] = [];
  private trick: { cards: Card[]; combo: Combo; by: string } | null = null;
  private chop: { value: number; payer: string; receiver: string } | null = null;
  /** Paid for a chop this round. */
  private chopped = new Set<string>();
  private turn: string | null = null;
  private mustPlay: Card | null = null;
  private lastWinner: string | null = null;
  private results: TienLenResult[] | null = null;

  start(ids: string[], deck: Card[]) {
    this.round++;
    this.playing = true;
    this.order = [...ids];
    this.hands = new Map(ids.map((id, i) => [id, deck.slice(i * 13, i * 13 + 13)]));
    this.delta = new Map(ids.map((id) => [id, 0]));
    ids.forEach((id) => this.points.set(id, this.points.get(id) ?? 0));
    [this.passed, this.declined, this.hasPlayed, this.out, this.chopped].forEach((s) => s.clear());
    this.finished = [];
    this.frozen = [];
    this.leavers = [];
    this.trick = this.chop = this.results = this.mustPlay = null;

    // shortcut: if two hands win instantly, the first seat takes it; rank them if this ever matters.
    const instant = ids.find((id) => isInstantWin(this.hand(id)));
    if (instant) return this.endInstantly(instant);

    if (this.lastWinner && ids.includes(this.lastWinner)) {
      this.setTurn(this.lastWinner);
    } else {
      const lowest = Math.min(...ids.flatMap((id) => this.hand(id)));
      this.mustPlay = lowest;
      this.setTurn(ids.find((id) => this.hand(id).includes(lowest))!);
    }
  }

  act(id: string, action: unknown) {
    if (!this.playing || !this.order.includes(id) || this.out.has(id)) throw new RuleError('You are not in this round.');
    const type = field(action, 'type');
    if (type === 'play') this.play(id, field(action, 'cards'));
    else if (type === 'pass') this.pass(id);
    else throw new RuleError('Unknown move.');
  }

  timeout() {
    if (!this.playing || !this.turn) return;
    if (this.trick) this.pass(this.turn);
    else this.play(this.turn, [Math.min(...this.hand(this.turn))]);
  }

  leave(id: string) {
    this.points.delete(id);
    if (this.lastWinner === id) this.lastWinner = null;
    if (!this.playing || !this.order.includes(id) || this.out.has(id)) return;
    this.out.add(id);
    this.leavers.push(id);
    if (this.mustPlay !== null && this.hand(id).includes(this.mustPlay)) this.mustPlay = null;
    if (this.inPlay().length <= 1) this.endRound();
    else if (this.turn === id) this.moveOn(id);
  }

  view(viewer: string): TienLenView {
    return {
      game: 'tienlen',
      playing: this.playing,
      round: this.round,
      turn: this.turn,
      hand: this.playing && !this.leavers.includes(viewer) ? this.hand(viewer) : [],
      seats: this.order.map((id) => ({
        id,
        cards: this.hand(id).length,
        passed: this.passed.has(id),
        out: this.out.has(id),
        left: this.leavers.includes(id),
      })),
      trick: this.trick && { cards: this.trick.cards, by: this.trick.by },
      chopOnly: this.chopOnly(),
      mustPlay: this.turn === viewer ? this.mustPlay : null,
      points: Object.fromEntries(this.points),
      results: this.results,
    };
  }

  private hand(id: string) {
    return this.hands.get(id) ?? [];
  }

  private inPlay() {
    return this.order.filter((id) => !this.out.has(id));
  }

  /** A passed player is on turn only for the late chance to chop. */
  private chopOnly() {
    return this.turn !== null && this.passed.has(this.turn);
  }

  private setTurn(id: string) {
    this.turn = id;
    this.step++;
  }

  private play(id: string, input: unknown) {
    const hand = this.hand(id);
    if (!Array.isArray(input) || new Set(input).size !== input.length || !input.every((c) => hand.includes(c))) {
      throw new RuleError('Those cards are not in your hand.');
    }
    const cards = (input as Card[]).slice().sort((a, b) => a - b);
    const combo = classify(cards);
    if (!combo) throw new RuleError('Those cards do not form a set you can play.');

    const prev = this.trick;
    const fourPairChop = prev !== null && prev.by !== id && isFourPairChop(cards, prev.cards);
    if (id !== this.turn && !fourPairChop) throw new RuleError('It is not your turn.');
    if (id === this.turn && this.chopOnly() && !fourPairChop) {
      throw new RuleError('You may only chop with four pairs in a row, or pass.');
    }
    if (this.mustPlay !== null && !cards.includes(this.mustPlay)) {
      throw new RuleError('The first play must include the lowest card.');
    }
    if (prev && !beats(combo, prev.combo)) throw new RuleError('That does not beat the cards on the table.');

    if (prev && isBomb(combo) && (isTwos(prev.combo) || isBomb(prev.combo))) {
      // A chain of chops adds up, and the last player chopped pays for all of it.
      const value = (this.chop?.value ?? 0) + chopValue(prev.cards, prev.combo);
      this.chop = { value, payer: prev.by, receiver: id };
    }
    this.hands.set(id, hand.filter((c) => !cards.includes(c)));
    this.hasPlayed.add(id);
    this.passed.delete(id);
    this.mustPlay = null;
    this.trick = { cards, combo, by: id };
    this.declined.clear();

    if (this.hand(id).length === 0) this.finish(id);
    if (this.inPlay().length <= 1) this.endRound();
    else this.moveOn(id);
  }

  private pass(id: string) {
    if (id !== this.turn) throw new RuleError('It is not your turn.');
    if (!this.trick) throw new RuleError('You lead this trick, so you must play.');
    this.passed.add(id);
    this.declined.add(id);
    this.moveOn(id);
  }

  private finish(id: string) {
    this.finished.push(id);
    this.out.add(id);
    if (this.finished.length > 1) return;
    this.frozen = this.inPlay().filter((p) => !this.hasPlayed.has(p));
    this.frozen.forEach((p) => this.out.add(p));
  }

  private moveOn(from: string) {
    const after = seatsAfter(this.order, from).filter((id) => !this.out.has(id));
    const trick = this.trick;
    const next = trick ? after.find((id) => id !== trick.by && !this.passed.has(id)) : after[0];
    if (next) return this.setTurn(next);

    // Chosen by card count, not by hand, so the pause does not give a bomb away.
    const late =
      trick && beats(TOP_FOUR_PAIRS, trick.combo)
        ? after.find((id) => id !== trick.by && !this.declined.has(id) && this.hand(id).length >= 8)
        : undefined;
    if (late) return this.setTurn(late);

    this.settleChop();
    this.trick = null;
    this.passed.clear();
    this.declined.clear();
    const winner = trick!.by;
    this.setTurn(this.out.has(winner) ? seatsAfter(this.order, winner).find((id) => !this.out.has(id))! : winner);
  }

  private pay(from: string, to: string, amount: number) {
    this.delta.set(from, this.delta.get(from)! - amount);
    this.delta.set(to, this.delta.get(to)! + amount);
  }

  private settleChop() {
    if (this.chop) {
      this.pay(this.chop.payer, this.chop.receiver, this.chop.value);
      this.chopped.add(this.chop.payer);
    }
    this.chop = null;
  }

  private endRound() {
    this.settleChop();
    const scale = PLACE_POINTS[this.order.length];
    const last = scale[scale.length - 1];
    const placed = [...this.finished, ...this.inPlay()];
    const ranking = [...placed, ...this.frozen, ...this.leavers];
    const notes = new Map<string, string>();

    placed.forEach((id, i) => this.delta.set(id, this.delta.get(id)! + scale[i]));
    this.leavers.forEach((id) => this.delta.set(id, this.delta.get(id)! + last));
    this.frozen.forEach((id) => {
      this.delta.set(id, this.delta.get(id)! + last * 2);
      notes.set(id, 'Played no cards');
    });
    for (const id of ranking.slice(1)) {
      const penalty = this.leavers.includes(id) ? 0 : heldPenalty(this.hand(id));
      if (penalty === 0) continue;
      this.pay(id, ranking[0], penalty);
      notes.set(id, [notes.get(id), 'Held 2s or bombs'].filter(Boolean).join(', '));
    }
    this.close(ranking, notes);
  }

  /** The source rules give no score for an instant win: everyone else pays the last-place amount. */
  private endInstantly(winner: string) {
    const last = Math.abs(PLACE_POINTS[this.order.length].at(-1)!);
    const others = this.order.filter((id) => id !== winner);
    others.forEach((id) => this.pay(id, winner, last));
    this.close([winner, ...others], new Map([[winner, 'Instant win']]));
  }

  private close(ranking: string[], notes: Map<string, string>) {
    ranking.forEach((id) => {
      if (this.points.has(id)) this.points.set(id, this.points.get(id)! + this.delta.get(id)!);
    });
    this.results = ranking.map((id, i) => ({
      id,
      place: i + 1,
      delta: this.delta.get(id)!,
      note: [notes.get(id) ?? (this.leavers.includes(id) && 'Left'), this.chopped.has(id) && 'Was chopped'].filter(Boolean).join(', '),
      cards: [...this.hand(id)].sort((a, b) => a - b),
    }));
    this.lastWinner = ranking[0];
    this.playing = false;
    this.turn = null;
    this.trick = null;
    this.step++;
  }
}
