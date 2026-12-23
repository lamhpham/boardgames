import { Duel, type DuelResult } from './duel';
import { field, RuleError, type Table } from './table';

export const BOARD_SIZE = 15;
const LINE = 5;
/** Across, down and both diagonals, as steps in rows and columns. */
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

export type Mark = 'X' | 'O';
type Board = (Mark | null)[];

export interface TicTacToeView {
  game: 'tictactoe';
  playing: boolean;
  round: number;
  turn: string | null;
  /** Row by row, from the top left. */
  board: Board;
  /** The square of the last Mark. */
  last: number | null;
  /** The squares of the winning line, or none. */
  line: number[];
  /** Whoever goes first comes first and plays X. */
  seats: { id: string; mark: Mark }[];
  points: Record<string, number>;
  result: DuelResult<'line' | 'full'> | null;
}

/** The squares with the same Mark that follow this one in one direction. */
function follow(board: Board, square: number, rows: number, columns: number): number[] {
  const found = [];
  let row = Math.floor(square / BOARD_SIZE) + rows;
  let column = (square % BOARD_SIZE) + columns;
  while (row < BOARD_SIZE && row >= 0 && column < BOARD_SIZE && column >= 0 && board[row * BOARD_SIZE + column] === board[square]) {
    found.push(row * BOARD_SIZE + column);
    row += rows;
    column += columns;
  }
  return found;
}

/** The squares of every line of five or more through this one. */
function linesThrough(board: Board, square: number): number[] {
  const lines = DIRECTIONS.map(([rows, columns]) => [...follow(board, square, rows, columns), ...follow(board, square, -rows, -columns)]);
  const others = lines.filter((line) => line.length + 1 >= LINE).flat();
  return others.length ? [square, ...others] : [];
}

export class TicTacToeTable extends Duel<'line' | 'full'> implements Table<TicTacToeView> {
  private board: Board = [];
  private last: number | null = null;
  private line: number[] = [];

  /** Too slow means lost: a random Mark would decide nothing. */
  timeout() {
    if (this.turn) this.finish(this.otherOf(this.turn), 'time');
  }

  view(): TicTacToeView {
    return {
      game: 'tictactoe',
      playing: this.playing,
      round: this.round,
      turn: this.turn,
      board: [...this.board],
      last: this.last,
      line: this.line,
      seats: this.order.map((id) => ({ id, mark: this.markOf(id) })),
      points: this.points,
      result: this.result,
    };
  }

  protected setUp() {
    this.board = Array<null>(BOARD_SIZE * BOARD_SIZE).fill(null);
    this.last = null;
    this.line = [];
    this.setTurn(this.order[0]);
  }

  protected move(id: string, action: unknown) {
    if (field(action, 'type') !== 'place') throw new RuleError('Unknown move.');
    if (id !== this.turn) throw new RuleError('It is not your turn.');
    const square = field(action, 'square');
    if (typeof square !== 'number' || this.board[square] === undefined) throw new RuleError('That is not a square on the board.');
    if (this.board[square]) throw new RuleError('That square is taken.');
    this.board[square] = this.markOf(id);
    this.last = square;
    this.line = linesThrough(this.board, square);
    if (this.line.length) this.finish(id, 'line');
    else if (this.board.every(Boolean)) this.finish(null, 'full');
    else this.setTurn(this.otherOf(id));
  }

  private markOf(id: string): Mark {
    return id === this.order[0] ? 'X' : 'O';
  }
}
