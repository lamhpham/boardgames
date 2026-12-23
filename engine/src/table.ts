import type { Card } from './cards';

/** A move the rules do not allow. The message is shown to the player. */
export class RuleError extends Error {}

/** The response times a Host can choose. null is no limit. */
export const RESPONSE_SECONDS = [10, 20, 30, null] as const;
const limits = RESPONSE_SECONDS.filter((seconds) => seconds !== null);
/** The choices in words, for the rules and the error message. */
export const RESPONSE_TEXT = `${limits.slice(0, -1).join(', ')} or ${limits.at(-1)} seconds, or no limit`;
/** The wait between a result and the automatic deal of the next round. */
export const DEAL_SECONDS = 15;
/** How long the Host has to answer a late arrival. */
export const REQUEST_SECONDS = 10;
export const START_CHIPS = 1000;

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
  /** Only in Battleship: a hit gives another turn. */
  shootAgain?: boolean;
}

/** Draws a whole number from 0 up to, but not including, the limit. The server's must be unpredictable. */
export type Chance = (limit: number) => number;

/** What a room needs from a game. A table lives as long as its room and does no I/O. */
export interface Table<View = unknown> {
  /** True from the start of a round until its result. */
  readonly playing: boolean;
  /** True while a match is unfinished, including between its rounds. */
  readonly matchActive: boolean;
  /** Changes whenever the turn clock must restart. */
  readonly step: number;
  /** The table's own limit for the current step. Without it, the Response Time applies. */
  readonly stepSeconds?: number;
  /** Starts the next round, with the settings of that moment. The ids are ignored while a match is active. */
  start(ids: string[], deck: Card[], settings: Settings): void;
  act(id: string, action: unknown): void;
  /** The time for this step is over. The rules of the game decide what happens, such as an automatic move or a lost round. */
  timeout(): void;
  leave(id: string): void;
  /** Only games that let late arrivals into an active match have it. */
  readonly lateArrivals?: {
    /** True when this person may still be added to the active match. */
    canAdd(id: string): boolean;
    /** Adds a player to the active match, between its rounds. */
    add(id: string): void;
  };
  /** Ends the match early. Only games whose match may be ended early have it. */
  endMatch?(): void;
  view(viewer: string): View;
}

export function field(action: unknown, key: string): unknown {
  return typeof action === 'object' && action !== null ? (action as Record<string, unknown>)[key] : undefined;
}

/** The ids after "from" in seating order, wrapping round and ending with "from" itself. */
export function seatsAfter(order: string[], from: string): string[] {
  const i = order.indexOf(from);
  return [...order.slice(i + 1), ...order.slice(0, i + 1)];
}
