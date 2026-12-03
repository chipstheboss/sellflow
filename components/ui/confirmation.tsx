"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { fr } from "@/lib/ui/fr";

const ConfirmContext = createContext<(message: string) => Promise<boolean>>(async () => false);

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<((confirmed: boolean) => void) | null>(null);

  useEffect(() => {
    if (message && !dialog.current?.open) dialog.current?.showModal();
  }, [message]);

  function confirm(text: string) {
    if (pending.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      if (dialog.current) dialog.current.returnValue = "";
      setMessage(text);
    });
  }

  return <ConfirmContext.Provider value={confirm}>
    {children}
    <dialog ref={dialog} className="app-dialog" aria-labelledby="action-confirm-title" aria-describedby="action-confirm-text"
      onClose={() => {
        pending.current?.(dialog.current?.returnValue === "confirm");
        pending.current = null;
        setMessage(undefined);
      }}>
      <div className="dialog-icon"><ShieldAlert size={21} /></div>
      <h2 id="action-confirm-title">{fr.confirmation.title}</h2>
      <p id="action-confirm-text">{message}</p>
      <form method="dialog" className="management-actions justify-end">
        <button className="secondary-button" value="cancel" autoFocus>{fr.confirmation.cancel}</button>
        <button className="primary-button" value="confirm">{fr.confirmation.confirm}</button>
      </form>
    </dialog>
  </ConfirmContext.Provider>;
}

export const useConfirmation = () => useContext(ConfirmContext);
