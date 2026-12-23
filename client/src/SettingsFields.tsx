import { FIRST_CHOICES, GAMES, isForTwo, RESPONSE_SECONDS, type First, type GameId, type Settings } from '@cards/engine';
import { secondsText } from './settingsText';

const FIRST_OPTIONS: Record<First, string> = { random: 'Random', host: 'Me', other: 'Other player' };

interface FieldProps {
  settings: Settings;
  /** Only shown as disabled, to keep the keyboard focus. The caller ignores changes meanwhile. */
  disabled?: boolean;
  onChange: (settings: Settings) => void;
}

interface Props extends FieldProps {
  game: GameId;
}

/** Also on its own beside the result of a round, where the loser may want to start the next one. */
export function FirstField({ settings, disabled, onChange }: FieldProps) {
  return (
    <label className="goes-first">
      Who goes first
      <select aria-disabled={disabled} value={settings.first} onChange={(e) => onChange({ ...settings, first: FIRST_CHOICES[e.target.selectedIndex] })}>
        {FIRST_CHOICES.map((first) => <option key={first} value={first}>{FIRST_OPTIONS[first]}</option>)}
      </select>
    </label>
  );
}

export function SettingsFields({ game, settings, disabled, onChange }: Props) {
  const { minPlayers, seats } = GAMES[game];
  return (
    <>
      {isForTwo(game) ? <FirstField settings={settings} disabled={disabled} onChange={onChange} /> : (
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
      {settings.shootAgain !== undefined && (
        <label className="one-line">
          After a hit
          <select aria-disabled={disabled} value={String(settings.shootAgain)} onChange={(e) => onChange({ ...settings, shootAgain: e.target.value === 'true' })}>
            <option value="true">Shoot again</option>
            <option value="false">Turn passes</option>
          </select>
        </label>
      )}
    </>
  );
}
