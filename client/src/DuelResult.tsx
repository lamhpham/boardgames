import type { DuelResult as Result } from '@cards/engine';

interface Props {
  table: { result: Result | null; round: number; seats: { id: string }[] };
  you: string;
  nameOf: (id: string) => string;
  /** Why a round ended, for the reasons that only this game has. */
  reasons?: Record<string, string>;
}

/** Who won a round for two, and why. */
export function DuelResult({ table: { result, round, seats }, you, nameOf, reasons }: Props) {
  const { winner, reason } = result!;
  const title = winner === null ? `Round ${round} is a draw.` : `${winner === you ? 'You win' : nameOf(winner) + ' wins'} round ${round}.`;
  const loser = seats.some((s) => s.id === you) && winner !== you ? 'You' : 'The other player';
  const why: Record<string, string> = { time: loser + ' ran out of time.', gaveUp: loser + ' gave up.', left: loser + ' left.', ...reasons };
  return <><b>{title}</b> {why[reason]}</>;
}
