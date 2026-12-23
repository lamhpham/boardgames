import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

export interface Question {
  text: string;
  yes: string;
  onYes: () => void;
}

interface Props extends Question {
  onClose: () => void;
  children: ReactNode;
}

/** Asks first. The browser's own confirm() stops the page, so the server would take the player for disconnected. */
export function Confirm({ text, yes, onYes, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const textId = useId();
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Closing gives the focus back. Removing the element alone would not.
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="confirm" role="alertdialog" aria-labelledby={textId} onClose={onClose}>
      <p id={textId} aria-live="polite">{text}</p>
      {/* Cancel comes first, so the focus starts there. */}
      <form method="dialog">
        <button>Cancel</button>
        <button className="primary" onClick={onYes}>{yes}</button>
      </form>
      {children}
    </dialog>
  );
}
