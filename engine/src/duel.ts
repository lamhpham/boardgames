import { field, RuleError } from './table';

/** How a Round for two ended. The winner is null after a draw. */
export interface DuelResult<Reason extends string = string> {
  winner: string | null;
  reason: Reason | 'time' | 'gaveUp' | 'left';
}

/** What every Game for exactly two Players shares: Points, giving up, leaving and the result. */
export abstract class Duel<Reason extends string> {
  playing = false;
  readonly matchActive = false;
  step = 0;
  protected round = 0;
  /** Whoever goes first comes first. */
  protected order: string[] = [];
  protected turn: string | null = null;
  protected result: DuelResult<Reason> | null = null;
  private readonly score = new Map<string, number>();

  start(ids: string[]) {
    this.round++;
    this.playing = true;
    this.order = [...ids];
    this.result = null;
    ids.forEach((id) => this.score.set(id, this.score.get(id) ?? 0));
    this.setUp();
  }

  act(id: string, action: unknown) {
    if (!this.playing || !this.order.includes(id)) throw new RuleError('You are not in this round.');
    if (field(action, 'type') === 'giveUp') this.finish(this.otherOf(id), 'gaveUp');
    else this.move(id, action);
  }

  leave(id: string) {
    this.score.delete(id);
    if (this.playing && this.order.includes(id)) this.finish(this.otherOf(id), 'left');
  }

  /** Prepares a new Round, with the order already set. */
  protected abstract setUp(): void;
  /** Any action but giving up, from a Player of this Round. */
  protected abstract move(id: string, action: unknown): void;

  protected get points(): Record<string, number> {
    return Object.fromEntries(this.score);
  }

  protected otherOf(id: string) {
    return this.order.find((other) => other !== id)!;
  }

  protected setTurn(id: string) {
    this.turn = id;
    this.step++;
  }

  /** A win is 1 Point. */
  protected finish(winner: string | null, reason: DuelResult<Reason>['reason']) {
    if (winner !== null) this.score.set(winner, this.score.get(winner)! + 1);
    this.result = { winner, reason };
    this.playing = false;
    this.turn = null;
    this.step++;
  }
}
