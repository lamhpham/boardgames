import { BlackjackTable, type BlackjackView } from './blackjack';
import { PokerTable, type PokerView } from './poker';
import type { Table } from './table';
import { isFourPairChop, TienLenTable, type TienLenView } from './tienLen';

export * from './cards';
export * from './table';
export { isFourPairChop };
export type { BlackjackView, PokerView, TienLenView };

export type TableView = TienLenView | BlackjackView | PokerView;

/** Without matches, rounds simply go on while the room is open. */
export const GAMES = {
  tienlen: { name: 'Tien Len', seats: 4, hasMatches: false, create: (): Table<TableView> => new TienLenTable() },
  blackjack: { name: 'Blackjack', seats: 6, hasMatches: true, create: (): Table<TableView> => new BlackjackTable() },
  poker: { name: 'Poker', seats: 6, hasMatches: true, create: (): Table<TableView> => new PokerTable() },
};
export type GameId = keyof typeof GAMES;

/** Everything the server tells one player about their room. */
export interface RoomView {
  code: string;
  game: GameId;
  you: string;
  hostId: string;
  players: { id: string; name: string; connected: boolean; ready: boolean }[];
  /** Why the host cannot start yet, or null. */
  startBlocked: string | null;
  /** Time left on the current turn, or before the next round is dealt. */
  msLeft: number | null;
  table: TableView | null;
}
