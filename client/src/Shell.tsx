import type { ReactNode } from 'react';
import { Avatar } from './Avatar';

export function Shell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="shell">
      <aside className="side">
        <p className="logo"><span aria-hidden>♠{'\u{FE0E}'}</span> Game Night</p>
        <p className="me"><Avatar name={name} /><span>{name}<small>Your name here</small></span></p>
      </aside>
      {children}
    </div>
  );
}
