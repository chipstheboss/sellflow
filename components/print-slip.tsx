"use client";

import { Printer } from "lucide-react";
import { createPortal, flushSync } from "react-dom";
import { useState, type ReactNode } from "react";

export function PrintSlip({ children }: { children: ReactNode }) {
  const [printing, setPrinting] = useState(false);
  return <>
    <button type="button" className="secondary-button" onClick={() => {
      flushSync(() => setPrinting(true));
      const close = () => setPrinting(false);
      window.addEventListener("afterprint", close, { once: true });
      try { window.print(); } catch (error) {
        window.removeEventListener("afterprint", close);
        close();
        throw error;
      }
    }}><Printer size={17} aria-hidden /> Imprimer le bon de livraison / PDF</button>
    {printing && createPortal(<article className="delivery-slip">{children}</article>, document.body)}
  </>;
}
