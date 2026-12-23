// The animals of the random names in server/src/identity.ts.
const ANIMALS: Record<string, string> = {
  Fox: '🦊', Otter: '🦦', Tiger: '🐯', Heron: '🦩', Gecko: '🦎', Buffalo: '🐃', Panda: '🐼', Crane: '🦢',
  Turtle: '🐢', Rabbit: '🐰', Falcon: '🦅', Squid: '🦑', Badger: '🦡', Koi: '🐟', Rooster: '🐓', Mole: '🐹',
};

/** The picture for the animal in a random name, such as "Sly Otter 42". */
export function Avatar({ name }: { name: string }) {
  return <span className="avatar" aria-hidden>{ANIMALS[name.split(' ')[1]] ?? '👤'}</span>;
}
