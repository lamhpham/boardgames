import { randomInt } from 'node:crypto';
import { DECK, GAMES, RuleError, TURN_SECONDS, type GameId, type RoomView, type Table, type TableView } from '@cards/engine';

export const RECONNECT_MS = 30_000;

interface Player {
  id: string;
  name: string;
  ready: boolean;
  /** Set while disconnected: frees the seat when it fires. */
  expiry: NodeJS.Timeout | null;
}

function shuffledDeck() {
  const deck = [...DECK];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export class Room {
  readonly players: Player[] = [];
  private readonly table: Table<TableView>;
  private hostId = '';
  private hasStarted = false;
  private step = -1;
  private turnTimer: NodeJS.Timeout | null = null;
  private deadline = 0;

  constructor(
    readonly code: string,
    readonly game: GameId,
    /** Called after every change. The room is finished once it has no players. */
    private readonly onChange: (room: Room) => void,
  ) {
    this.table = GAMES[game].create();
  }

  join(id: string, name: string) {
    if (this.players.length >= GAMES[this.game].seats) throw new RuleError('This room is full.');
    this.players.push({ id, name, ready: false, expiry: null });
    this.hostId ||= id;
    this.changed();
  }

  disconnected(id: string) {
    const player = this.find(id);
    player.expiry ??= setTimeout(() => this.leave(id), RECONNECT_MS);
    this.changed();
  }

  reconnected(id: string) {
    const player = this.find(id);
    if (player.expiry) clearTimeout(player.expiry);
    player.expiry = null;
    this.changed();
  }

  leave(id: string) {
    const player = this.find(id);
    if (player.expiry) clearTimeout(player.expiry);
    this.players.splice(this.players.indexOf(player), 1);
    this.table.leave(id);
    if (this.hostId === id) this.hostId = (this.players.find((p) => !p.expiry) ?? this.players[0])?.id ?? '';
    this.changed();
  }

  setReady(id: string, ready: boolean) {
    this.find(id).ready = ready;
    this.changed();
  }

  start(id: string) {
    if (id !== this.hostId) throw new RuleError('Only the host can start.');
    const blocked = this.startBlocked();
    if (blocked) throw new RuleError(blocked);
    this.table.start(this.players.map((p) => p.id), shuffledDeck());
    this.hasStarted = true;
    this.changed();
  }

  act(id: string, action: unknown) {
    this.table.act(id, action);
    this.changed();
  }

  view(id: string): RoomView {
    return {
      code: this.code,
      game: this.game,
      you: id,
      hostId: this.hostId,
      players: this.players.map((p) => ({ id: p.id, name: p.name, ready: p.ready, connected: !p.expiry })),
      startBlocked: this.startBlocked(),
      msLeft: this.turnTimer ? Math.max(0, this.deadline - Date.now()) : null,
      table: this.hasStarted ? this.table.view(id) : null,
    };
  }

  private find(id: string) {
    const player = this.players.find((p) => p.id === id);
    if (!player) throw new RuleError('You are not in this room.');
    return player;
  }

  private startBlocked(): string | null {
    if (this.table.playing) return 'A round is in progress.';
    if (this.table.matchActive) return null;
    if (this.players.length < 2) return 'Waiting for one more player.';
    const waiting = this.players.filter((p) => p.id !== this.hostId && !p.ready);
    return waiting.length ? 'Waiting for ' + waiting.map((p) => p.name).join(', ') + ' to be ready.' : null;
  }

  private changed() {
    if (this.table.step !== this.step || !this.players.length) {
      this.step = this.table.step;
      if (this.turnTimer) clearTimeout(this.turnTimer);
      this.turnTimer = null;
      if (this.table.playing && this.players.length) {
        this.deadline = Date.now() + TURN_SECONDS * 1000;
        this.turnTimer = setTimeout(() => {
          this.table.timeout();
          this.changed();
        }, TURN_SECONDS * 1000);
      }
    }
    this.onChange(this);
  }
}
