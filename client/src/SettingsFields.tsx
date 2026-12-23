import { GAMES, RESPONSE_SECONDS, type GameId, type Settings } from '@cards/engine';
import { secondsText } from './settingsText';

export function SettingsFields({ game, settings, onChange }: { game: GameId; settings: Settings; onChange: (settings: Settings) => void }) {
  const { minPlayers, seats } = GAMES[game];
  return (
    <>
      <label>
        Maximum players
        <select value={settings.maxPlayers} onChange={(e) => onChange({ ...settings, maxPlayers: Number(e.target.value) })}>
          {Array.from({ length: seats - minPlayers + 1 }, (_, i) => <option key={i}>{minPlayers + i}</option>)}
        </select>
      </label>
      <label>
        Response time
        <select
          value={String(settings.responseSeconds)}
          onChange={(e) => onChange({ ...settings, responseSeconds: RESPONSE_SECONDS[e.target.selectedIndex] })}
        >
          {RESPONSE_SECONDS.map((seconds) => <option key={seconds} value={String(seconds)}>{secondsText(seconds)}</option>)}
        </select>
      </label>
    </>
  );
}
