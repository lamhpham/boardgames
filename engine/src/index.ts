import { BlackjackTable, type BlackjackView } from './blackjack';
import { PokerTable, type PokerView } from './poker';
import type { Table } from './table';
import { TienLenTable, type TienLenView } from './tienLen';

export * from './cards';
export * from './table';
export type { BlackjackView, PokerView, TienLenView };

export type TableView = TienLenView | BlackjackView | PokerView;

export const GAMES = {
  tienlen: { name: 'Tien Len', seats: 4, create: (): Table<TableView> => new TienLenTable() },
  blackjack: { name: 'Blackjack', seats: 6, create: (): Table<TableView> => new BlackjackTable() },
  poker: { name: 'Poker', seats: 6, create: (): Table<TableView> => new PokerTable() },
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
  /** Time left on the current turn. */
  msLeft: number | null;
  table: TableView | null;
}
