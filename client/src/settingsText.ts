import { isForTwo, type First, type RoomView, type Settings } from '@cards/engine';

export const secondsText = (seconds: Settings['responseSeconds']) => (seconds === null ? 'No limit' : seconds + ' seconds');

/** Who goes first, in the words of one player. */
export const firstText = (first: First, isHost: boolean) =>
  first === 'random' ? 'random' : (first === 'host') === isHost ? 'you' : isHost ? 'the other player' : 'the host';

export function settingsText({ game, you, hostId, settings: { maxPlayers, responseSeconds, first, shootAgain } }: RoomView) {
  const size = isForTwo(game) ? 'For two players' : `Up to ${maxPlayers} ${maxPlayers === 1 ? 'player' : 'players'}`;
  return `${size}. Response time: ${secondsText(responseSeconds).toLowerCase()}.`
    + (first ? ` Who goes first: ${firstText(first, you === hostId)}.` : '')
    + (shootAgain === undefined ? '' : ` After a hit: ${shootAgain ? 'shoot again' : 'the turn passes'}.`);
}
