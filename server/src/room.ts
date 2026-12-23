import { randomInt } from 'node:crypto';
import { DEAL_SECONDS, DECK, field, FIRST_CHOICES, GAMES, isForTwo, playersOver, REQUEST_SECONDS, RESPONSE_SECONDS, RESPONSE_TEXT, RuleError, type Chance, type GameId, type RequestState, type RoomView, type Settings, type Table, type TableView } from '@cards/engine';

export const RECONNECT_MS = 30_000;

interface Player {
  id: string;
  name: string;
  ready: boolean;
  /** Set while disconnected: frees the seat when it fires. */
  expiry: NodeJS.Timeout | null;
  /** Set for a late arrival who asked to play in the active match. */
  request: { state: RequestState; deadline: number; timer: NodeJS.Timeout } | null;
}

function shuffledDeck() {
  const deck = [...DECK];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Reads the settings a client sent. */
export function parseSettings(game: GameId, payload: unknown): Settings {
  const { minPlayers, seats } = GAMES[game];
  const maxPlayers = field(payload, 'maxPlayers');
  if (typeof maxPlayers !== 'number' || !Number.isInteger(maxPlayers) || maxPlayers < minPlayers || maxPlayers > seats) {
    throw new RuleError(isForTwo(game) ? 'This game is for exactly 2 players.' : `Choose from ${minPlayers} to ${seats} players.`);
  }
  const wanted = field(payload, 'responseSeconds');
  const responseSeconds = RESPONSE_SECONDS.find((seconds) => seconds === wanted);
  if (responseSeconds === undefined) throw new RuleError(`Choose a response time of ${RESPONSE_TEXT}.`);
  const settings: Settings = { maxPlayers, responseSeconds };
  if (isForTwo(game)) {
    const first = FIRST_CHOICES.find((choice) => choice === field(payload, 'first'));
    if (!first) throw new RuleError('Choose who goes first: random, the host or the other player.');
    settings.first = first;
  }
  if (game === 'battleship') {
    const shootAgain = field(payload, 'shootAgain');
    if (typeof shootAgain !== 'boolean') throw new RuleError('Choose whether a hit lets a player shoot again.');
    settings.shootAgain = shootAgain;
  }
  return settings;
}

export class Room {
  readonly players: Player[] = [];
  private readonly table: Table<TableView>;
  private hostId = '';
  private hasStarted = false;
  private step = -1;
  /** Runs out the current turn, or the wait before the next deal. */
  private timer: NodeJS.Timeout | null = null;
  private deadline = 0;
  /** The wait is over: deal as soon as nothing blocks it. */
  private dealDue = false;

  constructor(
    readonly code: string,
    readonly game: GameId,
    private settings: Settings,
    /** Called after every change. The room is finished once it has no players. */
    private readonly onChange: (room: Room) => void,
    /** Cryptographic, because a guessable one would give away what a table hides. Tests pass a fixed one. */
    private readonly chance: Chance = (limit) => randomInt(limit),
  ) {
    this.table = GAMES[game].create(chance);
  }

  join(id: string, name: string) {
    if (this.players.length >= this.settings.maxPlayers) throw new RuleError('This room is full.');
    const player: Player = { id, name, ready: false, expiry: null, request: null };
    this.players.push(player);
    if (this.table.lateArrivals?.canAdd(id)) this.openRequest(player);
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
    this.unseat(this.find(id));
    if (this.hostId === id) this.hostId = (this.players.find((p) => !p.expiry) ?? this.players[0])?.id ?? '';
    this.changed();
  }

  setReady(id: string, ready: boolean) {
    this.find(id).ready = ready;
    this.changed();
  }

  /** Returns who had to go. The host must have named exactly them, because someone may join or leave while the host confirms. */
  changeSettings(id: string, settings: Settings, named: unknown[]): string[] {
    if (id !== this.hostId) throw new RuleError('Only the host can change the settings.');
    if (this.table.playing || this.table.matchActive) throw new RuleError('The settings cannot change while a match or round is being played.');
    const removed = playersOver(this.players, this.hostId, settings.maxPlayers);
    if (removed.length !== named.length || !removed.every((p) => named.includes(p.id))) {
      throw new RuleError('The players in the room have changed. Choose the maximum again.');
    }
    // All at once: a change after each one could deal a round to a player who is about to go.
    removed.forEach((p) => this.unseat(p));
    this.settings = settings;
    this.changed();
    return removed.map((p) => p.id);
  }

  start(id: string) {
    if (id !== this.hostId) throw new RuleError('Only the host can start.');
    const blocked = this.startBlocked();
    if (blocked) throw new RuleError(blocked);
    this.deal();
  }

  answer(id: string, playerId: unknown, accept: boolean) {
    if (id !== this.hostId) throw new RuleError('Only the host can answer.');
    const request = this.players.find((p) => p.id === playerId)?.request;
    if (request?.state !== 'open') throw new RuleError('This request is no longer open.');
    clearTimeout(request.timer);
    request.state = accept ? 'accepted' : 'refused';
    this.changed();
  }

  endMatch(id: string) {
    if (id !== this.hostId) throw new RuleError('Only the host can end the match.');
    if (!this.table.endMatch) throw new RuleError('Only a Blackjack match can be ended early.');
    this.table.endMatch();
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
      settings: this.settings,
      players: this.players.map((p) => ({ id: p.id, name: p.name, ready: p.ready, connected: !p.expiry })),
      openRequests: this.players.flatMap(({ id: from, request }) =>
        id === this.hostId && request?.state === 'open' ? [{ id: from, msLeft: Math.max(0, request.deadline - Date.now()) }] : [],
      ),
      myRequest: this.players.find((p) => p.id === id)?.request?.state ?? null,
      startBlocked: this.startBlocked(),
      msLeft: this.timer ? Math.max(0, this.deadline - Date.now()) : null,
      table: this.hasStarted ? this.table.view(id) : null,
    };
  }

  private find(id: string) {
    const player = this.players.find((p) => p.id === id);
    if (!player) throw new RuleError('You are not in this room.');
    return player;
  }

  private unseat(player: Player) {
    if (player.expiry) clearTimeout(player.expiry);
    this.endRequest(player);
    this.players.splice(this.players.indexOf(player), 1);
    this.table.leave(player.id);
  }

  private startBlocked(): string | null {
    if (this.table.playing) return 'A round is in progress.';
    if (this.table.matchActive) return null;
    if (this.players.length < GAMES[this.game].minPlayers) return 'Waiting for one more player.';
    const waiting = this.players.filter((p) => p.id !== this.hostId && !p.ready);
    return waiting.length ? 'Waiting for ' + waiting.map((p) => p.name).join(', ') + ' to be ready.' : null;
  }

  /** The first round, and the first of each match, wait for the host instead. */
  private roundFollows() {
    return this.hasStarted && this.players.length > 0 && (this.table.matchActive || !GAMES[this.game].hasMatches);
  }

  private openRequest(player: Player) {
    const timer = setTimeout(() => {
      player.request!.state = 'refused';
      this.changed();
    }, REQUEST_SECONDS * 1000);
    player.request = { state: 'open', deadline: Date.now() + REQUEST_SECONDS * 1000, timer };
  }

  private endRequest(player: Player) {
    clearTimeout(player.request?.timer);
    player.request = null;
  }

  /** The order of arrival. In a Game for two, the settings and the host of this moment decide who goes first. */
  private order() {
    const ids = this.players.map((p) => p.id);
    if (!isForTwo(this.game)) return ids;
    const { first } = this.settings;
    const others = ids.filter((id) => id !== this.hostId);
    return first === 'host' || (first === 'random' && this.chance(2) === 0) ? [this.hostId, ...others] : [...others, this.hostId];
  }

  private deal() {
    for (const player of this.players) {
      if (player.request?.state !== 'accepted') continue;
      this.table.lateArrivals?.add(player.id);
      this.endRequest(player);
      // Like everyone else in the match, they need not say it again for the next one.
      player.ready = true;
    }
    this.table.start(this.order(), shuffledDeck(), this.settings);
    this.hasStarted = true;
    this.changed();
  }

  private changed() {
    if (!this.table.matchActive) this.players.forEach((p) => this.endRequest(p));
    if (this.table.step !== this.step || !this.players.length) {
      this.step = this.table.step;
      this.stopClock();
      this.dealDue = false;
      if (this.table.playing && this.players.length) {
        const { stepSeconds = this.settings.responseSeconds } = this.table;
        if (stepSeconds !== null) {
          this.runClock(stepSeconds, () => {
            this.table.timeout();
            this.changed();
          });
        }
      } else if (this.roundFollows()) {
        this.runClock(DEAL_SECONDS, () => {
          this.timer = null;
          this.dealDue = true;
          this.changed();
        });
      }
    }
    // Leaving can end a match between rounds, which does not change the step.
    if (!this.table.playing && !this.roundFollows()) this.stopClock();
    if (this.dealDue && !this.startBlocked()) return this.deal();
    this.onChange(this);
  }

  private runClock(seconds: number, done: () => void) {
    this.deadline = Date.now() + seconds * 1000;
    this.timer = setTimeout(done, seconds * 1000);
  }

  private stopClock() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
