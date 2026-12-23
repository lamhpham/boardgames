import { useState } from 'react';
import type { Card } from '@cards/engine';
import { tokenKey } from './socket';
import { load, save } from './storage';

const key = 'hand of ' + tokenKey;

/** Your Hand in your own order, which the server never sees, and a way to change it. Only the latest Round is kept. */
export function useHandOrder(code: string, round: number, dealt: Card[]): [Card[], (cards: Card[]) => void] {
  const [own, setOwn] = useState<{ code: string; round: number; cards: Card[] } | null>(() => JSON.parse(load(key) ?? 'null'));
  const fits = own?.code === code && own.round === round && dealt.every((card) => own.cards.includes(card));

  function arrange(cards: Card[]) {
    const next = { code, round, cards };
    setOwn(next);
    save(key, JSON.stringify(next));
  }
  return [fits ? own.cards.filter((card) => dealt.includes(card)) : dealt, arrange];
}
