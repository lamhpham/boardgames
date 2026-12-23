import { useEffect, useState } from 'react';
import type { TableView } from '@cards/engine';
import { load, save } from './storage';

const isMuted = () => load('muted') === 'yes';

let audio: AudioContext | undefined;
// Browsers allow sound only after a click or key press, and iPhones only if the audio starts inside one.
function unlock() {
  audio ??= new AudioContext();
  // A refusal only means no sound yet. The next click tries again.
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
addEventListener('click', unlock);
addEventListener('keydown', unlock);

function chime() {
  // A sound started while blocked would play late, so it is dropped.
  if (audio?.state !== 'running') return;
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.setValueAtTime(660, now);
  tone.frequency.setValueAtTime(880, now + 0.12);
  volume.gain.setValueAtTime(0.2, now);
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.4);
}

/** Names what you must do now, or null. A new name is a new turn, even when nobody else moved in between. */
function turnOf(table: TableView | null, you: string) {
  if (table?.game === 'blackjack' && table.bets) return 'bet';
  if (table?.game === 'battleship' && table.placing) return table.seats.some((s) => s.id === you && !s.ready) ? 'place' : null;
  if (table?.turn !== you) return null;
  // The last to act before new shared cards can be the first to act after them.
  if (table.game === 'poker') return 'act on ' + table.board.length;
  // In Tien Len you can win a trick and lead the next, or stay on turn while someone chops the cards you had to beat.
  return table.game === 'tienlen' && table.trick ? 'beat ' + table.trick.cards.join() : 'act';
}

/** Tells you once that your turn has started: a sound, a vibration and the tab title. */
export function useTurnSignal(table: TableView | null, you: string) {
  const [muted, setMuted] = useState(isMuted);
  const turn = turnOf(table, you);

  useEffect(() => {
    if (!turn) return;
    if (!isMuted()) chime();
    // Not every browser has it, whatever the types say.
    navigator.vibrate?.(200);
    const title = document.title;
    document.title = 'Your turn! ' + title;
    return () => {
      document.title = title;
    };
  }, [turn]);

  const toggleMuted = () => {
    save('muted', muted ? 'no' : 'yes');
    setMuted(!muted);
  };
  return { muted, toggleMuted };
}
