import { GAMES, isForTwo, RESPONSE_SECONDS, type GameId, type Settings } from '@cards/engine';
import { secondsText } from './settingsText';

interface Props {
  game: GameId;
  settings: Settings;
  /** Only shown as disabled, to keep the keyboard focus. The caller ignores changes meanwhile. */
  disabled?: boolean;
  onChange: (settings: Settings) => void;
}

export function SettingsFields({ game, settings, disabled, onChange }: Props) {
  const { minPlayers, seats } = GAMES[game];
  return (
    <>
      {!isForTwo(game) && (
        <label>
          Maximum players
          <select aria-disabled={disabled} value={settings.maxPlayers} onChange={(e) => onChange({ ...settings, maxPlayers: Number(e.target.value) })}>
            {Array.from({ length: seats - minPlayers + 1 }, (_, i) => <option key={i}>{minPlayers + i}</option>)}
          </select>
        </label>
      )}
      <label>
        Response time
        <select
          aria-disabled={disabled}
          value={String(settings.responseSeconds)}
          onChange={(e) => onChange({ ...settings, responseSeconds: RESPONSE_SECONDS[e.target.selectedIndex] })}
        >
          {RESPONSE_SECONDS.map((seconds) => <option key={seconds} value={String(seconds)}>{secondsText(seconds)}</option>)}
        </select>
      </label>
    </>
  );
}
