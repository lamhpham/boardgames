const VALUES = [500, 100, 25, 5, 1];

/** A slider that moves in round amounts and still reaches the exact limits. Its position can lie just outside them, so read the amount. */
export function amountSlider({ min, max }: { min: number; max: number }, step: number, wanted: number) {
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step;
  const value = Math.min(high, Math.max(low, wanted));
  const amount = Math.min(max, Math.max(min, value));
  return { amount, slider: { type: 'range', min: low, max: high, step, value, 'aria-valuetext': String(amount) } };
}

/** Stacks worth the amount, largest value first. A stack stops growing at eight Chips, so write the exact amount beside it. */
export function Chips({ amount }: { amount: number }) {
  let rest = amount;
  const stacks = VALUES.map((value) => {
    const count = Math.min(8, Math.floor(rest / value));
    rest %= value;
    return { value, count };
  });
  return (
    <span className="chips" aria-hidden>
      {stacks.filter((s) => s.count > 0).map(({ value, count }) => (
        <span key={value} className={'stack c' + value}>{Array.from({ length: count }, (_, i) => <i key={i} />)}</span>
      ))}
    </span>
  );
}
