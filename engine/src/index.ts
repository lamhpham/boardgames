import { BattleshipTable, isSunk, PLACING_SECONDS, SEA_SIZE, shipSquares, touchingShips, type BattleshipView, type Ship, type Shot } from './battleship';
import { BlackjackTable, type BlackjackResult, type BlackjackView } from './blackjack';
import { PokerTable, type PokerView } from './poker';
import type { DuelResult } from './duel';
import type { Chance, RESPONSE_SECONDS, Table } from './table';
import { BOARD_SIZE, TicTacToeTable, type Mark, type TicTacToeView } from './ticTacToe';
import { isFourPairChop, TienLenTable, type TienLenView } from './tienLen';

export * from './cards';
export * from './table';
export { BOARD_SIZE, isFourPairChop, isSunk, PLACING_SECONDS, SEA_SIZE, shipSquares, touchingShips };
export type { BattleshipView, BlackjackResult, BlackjackView, DuelResult, Mark, PokerView, Ship, Shot, TicTacToeView, TienLenView };

export type CardTableView = TienLenView | BlackjackView | PokerView;
export type TableView = CardTableView | TicTacToeView | BattleshipView;

export type GameId = 'tienlen' | 'blackjack' | 'poker' | 'tictactoe' | 'battleship';

interface GameInfo {
  name: string;
  /** A Room seats between minPlayers and seats. */
  minPlayers: number;
  seats: number;
  /** Without matches, rounds simply go on while the room is open. */
  hasMatches: boolean;
  create: (chance: Chance) => Table<TableView>;
}

export const GAMES: Record<GameId, GameInfo> = {
  tienlen: { name: 'Tien Len', minPlayers: 2, seats: 4, hasMatches: false, create: () => new TienLenTable() },
  blackjack: { name: 'Blackjack', minPlayers: 1, seats: 6, hasMatches: true, create: () => new BlackjackTable() },
  poker: { name: 'Poker', minPlayers: 2, seats: 6, hasMatches: true, create: () => new PokerTable() },
  tictactoe: { name: 'Tic-tac-toe', minPlayers: 2, seats: 2, hasMatches: false, create: () => new TicTacToeTable() },
  battleship: { name: 'Battleship', minPlayers: 2, seats: 2, hasMatches: false, create: (chance) => new BattleshipTable(chance) },
};

/** For exactly two Players: the Host chooses who goes first instead of a maximum. */
export const isForTwo = (game: GameId) => GAMES[game].seats === 2;

/** Who goes first in a Game for two. "other" is the Player who is not the Host. */
export const FIRST_CHOICES = ['random', 'host', 'other'] as const;
export type First = (typeof FIRST_CHOICES)[number];

/** What the Host chooses for a Room. The optional ones exist only in the Games that need them. */
export interface Settings {
  maxPlayers: number;
  /** For each turn and each Blackjack bet. null is no limit. */
  responseSeconds: (typeof RESPONSE_SECONDS)[number];
  /** Only in a Game for two. Random is drawn again for every Round. */
  first?: First;
}

export const defaultSettings = (game: GameId): Settings => ({
  maxPlayers: GAMES[game].seats,
  responseSeconds: 20,
  ...(isForTwo(game) && { first: 'random' }),
});

/** A late arrival's request to play in a Blackjack match. */
export type RequestState = 'open' | 'accepted' | 'refused';

/** Who a maximum leaves no seat for: the newest arrivals, but never the Host. Players are in order of arrival. */
export const playersOver = <P extends { id: string }>(players: P[], hostId: string, maxPlayers: number) =>
  players.filter((p) => p.id !== hostId).slice(maxPlayers - 1);

/** Everything the server tells one player about their room. */
export interface RoomView {
  code: string;
  game: GameId;
  you: string;
  hostId: string;
  settings: Settings;
  players: { id: string; name: string; connected: boolean; ready: boolean }[];
  /** Late arrivals who wait for an answer. Only the host gets them. */
  openRequests: { id: string; msLeft: number }[];
  /** The state of your own request to join the match, or null. */
  myRequest: RequestState | null;
  /** Why the host cannot start yet, or null. */
  startBlocked: string | null;
  /** Time left on the current turn, or before the next round is dealt. null when no clock runs. */
  msLeft: number | null;
  table: TableView | null;
}
