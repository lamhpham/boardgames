import { isForTwo, type GameId, type Settings } from '@cards/engine';

export const secondsText = (seconds: Settings['responseSeconds']) => (seconds === null ? 'No limit' : seconds + ' seconds');

export const settingsText = (game: GameId, { maxPlayers, responseSeconds }: Settings) =>
  `${isForTwo(game) ? 'For two players' : `Up to ${maxPlayers} ${maxPlayers === 1 ? 'player' : 'players'}`}. Response time: ${secondsText(responseSeconds).toLowerCase()}.`;
