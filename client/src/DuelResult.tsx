import type { DuelResult as Result } from '@cards/engine';

interface Props<Reason extends string> {
  table: { result: Result<Reason> | null; round: number; seats: { id: string }[] };
  you: string;
  nameOf: (id: string) => string;
  /** Why a round ended, for the reasons that only this game has. */
  reasons: Record<Reason, string>;
}

/** Who won a round for two, and why. */
export function resultText<Reason extends string>({ table: { result, round, seats }, you, nameOf, reasons }: Props<Reason>) {
  const { winner, reason } = result!;
  const title = winner === null ? `Round ${round} is a draw` : `${winner === you ? 'You win' : nameOf(winner) + ' wins'} round ${round}`;
  const loser = seats.some((s) => s.id === you) && winner !== you ? 'You' : 'The other player';
  const why: Record<Result<Reason>['reason'], string> = { time: loser + ' ran out of time.', gaveUp: loser + ' gave up.', left: loser + ' left.', ...reasons };
  return { title, why: why[reason] };
}

/** The same on one line. */
export function DuelResult<Reason extends string>(props: Props<Reason>) {
  const { title, why } = resultText(props);
  return <><b>{title}.</b> {why}</>;
}
