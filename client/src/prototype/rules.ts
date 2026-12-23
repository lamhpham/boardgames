// PROTOTYPE, throwaway. Just enough rules and a simple fake opponent.
export const N = 15;
export type Mark = 'X' | 'O';
export type Cells = (Mark | null)[];
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

function walk(cells: Cells, at: number, mark: Mark, dr: number, dc: number) {
  const found: number[] = [];
  let r = Math.floor(at / N) + dr;
  let c = (at % N) + dc;
  while (r >= 0 && c >= 0 && r < N && c < N && cells[r * N + c] === mark) {
    found.push(r * N + c);
    r += dr;
    c += dc;
  }
  return { found, open: r >= 0 && c >= 0 && r < N && c < N && cells[r * N + c] === null };
}

export function winLine(cells: Cells, at: number): number[] | null {
  for (const [dr, dc] of DIRS) {
    const line = [...walk(cells, at, cells[at]!, dr, dc).found, at, ...walk(cells, at, cells[at]!, -dr, -dc).found];
    if (line.length >= 5) return line.sort((a, b) => a - b);
  }
  return null;
}

function worth(cells: Cells, at: number, mark: Mark) {
  return DIRS.reduce((sum, [dr, dc]) => {
    const a = walk(cells, at, mark, dr, dc);
    const b = walk(cells, at, mark, -dr, -dc);
    const n = 1 + a.found.length + b.found.length;
    return sum + (n >= 5 ? 1e6 : 10 ** n * (Number(a.open) + Number(b.open)));
  }, 0);
}

/** Stops four in a row, but sometimes misses three, so that you can win. */
export function botMark(cells: Cells, mark: Mark) {
  const other = mark === 'X' ? 'O' : 'X';
  let best = 112;
  let top = -1;
  cells.forEach((cell, at) => {
    if (cell) return;
    const middle = 14 - Math.abs(Math.floor(at / N) - 7) - Math.abs((at % N) - 7);
    const score = (worth(cells, at, mark) * 1.2 + worth(cells, at, other)) * (0.6 + Math.random() * 0.8) + middle * 6;
    if (score > top) [best, top] = [at, score];
  });
  return best;
}

export const G = 10;
export interface Ship { id: string; name: string; len: number; r: number; c: number; v: boolean }
const KINDS = [['carrier', 'Carrier', 5], ['battleship', 'Battleship', 4], ['cruiser', 'Cruiser', 3], ['submarine', 'Submarine', 3], ['destroyer', 'Destroyer', 2]] as const;

export const shipCells = (s: Ship) => Array.from({ length: s.len }, (_, i) => (s.r + (s.v ? i : 0)) * G + s.c + (s.v ? 0 : i));
const near = (a: number, b: number) => Math.abs(Math.floor(a / G) - Math.floor(b / G)) <= 1 && Math.abs((a % G) - (b % G)) <= 1;
const touching = (a: Ship, b: Ship) => shipCells(a).some((x) => shipCells(b).some((y) => near(x, y)));
export const badShips = (fleet: Ship[]) => fleet.filter((s) => fleet.some((o) => o !== s && touching(s, o))).map((s) => s.id);
export const clamp = (s: Ship): Ship => ({ ...s, r: Math.max(0, Math.min(G - (s.v ? s.len : 1), s.r)), c: Math.max(0, Math.min(G - (s.v ? 1 : s.len), s.c)) });
export const isSunk = (s: Ship, shots: number[]) => shipCells(s).every((x) => shots.includes(x));
const rand = (n: number) => Math.floor(Math.random() * n);

export function randomFleet(): Ship[] {
  for (;;) {
    const fleet: Ship[] = [];
    for (const [id, name, len] of KINDS) {
      for (let tries = 0; tries < 200; tries++) {
        const v = Math.random() < 0.5;
        const ship = { id, name, len, v, r: rand(G - (v ? len - 1 : 0)), c: rand(G - (v ? 0 : len - 1)) };
        if (fleet.some((o) => touching(ship, o))) continue;
        fleet.push(ship);
        break;
      }
    }
    if (fleet.length === KINDS.length) return fleet;
  }
}

/** Finishes a ship it has hit, and otherwise shoots at random. */
export function botShot(fleet: Ship[], shots: number[]) {
  const sunkCells = fleet.filter((s) => isSunk(s, shots)).flatMap(shipCells);
  const free = Array.from({ length: G * G }, (_, i) => i).filter((x) => !shots.includes(x) && !sunkCells.some((y) => near(x, y)));
  const all = fleet.flatMap(shipCells);
  const hits = shots.filter((x) => all.includes(x) && !sunkCells.includes(x));
  const beside = free.filter((x) => hits.some((h) => near(x, h) && (Math.floor(x / G) === Math.floor(h / G) || x % G === h % G)));
  const inLine = beside.filter((x) => hits.length > 1 && hits.every((h) => (hits[0] % G === hits[1] % G ? h % G === x % G : Math.floor(h / G) === Math.floor(x / G))));
  const from = inLine.length ? inLine : beside.length ? beside : free;
  return from[rand(from.length)];
}

export const place = (at: number, size: number) => 'ABCDEFGHIJKLMNO'[at % size] + (Math.floor(at / size) + 1);
