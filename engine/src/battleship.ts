import { Duel, type DuelResult } from './duel';
import { field, RuleError, type Chance, type Table } from './table';

export const SEA_SIZE = 10;
export const PLACING_SECONDS = 60;
/** The largest first, so that a random placement always finds room for the next one. */
const SHIPS = [['carrier', 5], ['battleship', 4], ['cruiser', 3], ['submarine', 3], ['destroyer', 2]] as const;

export interface Ship {
  id: (typeof SHIPS)[number][0];
  length: number;
  /** Its first square, at the top or on the left. Squares count row by row, from the top left. */
  square: number;
  /** Runs down instead of across. */
  upright: boolean;
}

export interface BattleshipView {
  game: 'battleship';
  playing: boolean;
  round: number;
  /** True until both Players are ready or the time is up. */
  placing: boolean;
  turn: string | null;
  seats: { id: string; ready: boolean }[];
  /** By Player: only the viewer's own Fleet before the result, and both after it. */
  fleets: Record<string, Ship[]>;
  points: Record<string, number>;
  result: DuelResult<never> | null;
}

const rowOf = (square: number) => Math.floor(square / SEA_SIZE);
const columnOf = (square: number) => square % SEA_SIZE;

export const shipSquares = ({ length, square, upright }: Ship) => Array.from({ length }, (_, i) => square + i * (upright ? SEA_SIZE : 1));

const isNear = (a: number, b: number) => Math.abs(rowOf(a) - rowOf(b)) <= 1 && Math.abs(columnOf(a) - columnOf(b)) <= 1;
const touch = (a: Ship, b: Ship) => shipSquares(a).some((x) => shipSquares(b).some((y) => isNear(x, y)));
/** The ships that lie on or beside another one, also diagonally. */
export const touchingShips = (fleet: Ship[]) => fleet.filter((ship) => fleet.some((other) => other !== ship && touch(ship, other)));

const isOnGrid = ({ length, square, upright }: Ship) =>
  Number.isInteger(square) && square >= 0 && square < SEA_SIZE * SEA_SIZE && (upright ? rowOf(square) : columnOf(square)) + length <= SEA_SIZE;

function randomFleet(chance: Chance): Ship[] {
  const fleet: Ship[] = [];
  for (const [id, length] of SHIPS) {
    const free = Array.from({ length: SEA_SIZE * SEA_SIZE }, (_, square) => [true, false].map((upright) => ({ id, length, square, upright })))
      .flat()
      .filter((ship) => isOnGrid(ship) && !fleet.some((other) => touch(ship, other)));
    fleet.push(free[chance(free.length)]);
  }
  return fleet;
}

/** Reads the Fleet a client sent. Its ships may still touch. */
function readFleet(sent: unknown): Ship[] {
  const ships: unknown[] = Array.isArray(sent) ? sent : [];
  return SHIPS.map(([id, length]) => {
    const found = ships.find((ship) => field(ship, 'id') === id);
    if (ships.length !== SHIPS.length || field(found, 'length') !== length) throw new RuleError('A fleet has five ships, of 5, 4, 3, 3 and 2 squares.');
    const ship = { id, length, square: field(found, 'square') as number, upright: field(found, 'upright') as boolean };
    if (typeof ship.upright !== 'boolean' || !isOnGrid(ship)) throw new RuleError('Every ship must be on the grid.');
    return ship;
  });
}

export class BattleshipTable extends Duel<never> implements Table<BattleshipView> {
  private placing = false;
  private fleets: Record<string, Ship[]> = {};
  private ready: string[] = [];

  constructor(private readonly chance: Chance) {
    super();
  }

  /** Nobody can shoot yet, so no turn needs a limit after placing. */
  get stepSeconds() {
    return this.placing ? PLACING_SECONDS : null;
  }

  timeout() {
    if (!this.placing) return;
    for (const id of this.order) if (touchingShips(this.fleets[id]).length) this.fleets[id] = randomFleet(this.chance);
    this.endPlacing();
  }

  view(viewer: string): BattleshipView {
    return {
      game: 'battleship',
      playing: this.playing,
      round: this.round,
      placing: this.placing,
      turn: this.turn,
      seats: this.order.map((id) => ({ id, ready: this.ready.includes(id) })),
      fleets: Object.fromEntries(Object.entries(this.fleets).filter(([id]) => id === viewer || this.result)),
      points: this.points,
      result: this.result,
    };
  }

  protected setUp() {
    this.fleets = Object.fromEntries(this.order.map((id) => [id, randomFleet(this.chance)]));
    this.ready = [];
    this.placing = true;
    this.step++;
  }

  protected move(id: string, action: unknown) {
    const type = field(action, 'type');
    if (type !== 'arrange' && type !== 'random' && type !== 'ready') throw new RuleError('Unknown move.');
    if (!this.placing || this.ready.includes(id)) throw new RuleError('Your fleet can no longer change.');
    if (type === 'arrange') this.fleets[id] = readFleet(field(action, 'fleet'));
    else if (type === 'random') this.fleets[id] = randomFleet(this.chance);
    else {
      if (touchingShips(this.fleets[id]).length) throw new RuleError('Ships cannot touch, not even diagonally.');
      this.ready.push(id);
      if (this.ready.length === this.order.length) this.endPlacing();
    }
  }

  protected finish(...ending: Parameters<Duel<never>['finish']>) {
    this.placing = false;
    super.finish(...ending);
  }

  private endPlacing() {
    this.placing = false;
    this.step++;
  }
}
