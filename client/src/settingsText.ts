import type { Settings } from '@cards/engine';

export const secondsText = (seconds: Settings['responseSeconds']) => (seconds === null ? 'No limit' : seconds + ' seconds');

export const settingsText = ({ maxPlayers, responseSeconds }: Settings) =>
  `Up to ${maxPlayers} ${maxPlayers === 1 ? 'player' : 'players'}. Response time: ${secondsText(responseSeconds).toLowerCase()}.`;
