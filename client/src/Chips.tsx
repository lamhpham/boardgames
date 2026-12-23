const VALUES = [500, 100, 25, 5, 1];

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
