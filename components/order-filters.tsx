"use client";

import { useId, useState, type ReactNode } from "react";

export function OrderFilters({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <>
    <button className="secondary-button order-filters-toggle" type="button" aria-expanded={open}
      aria-controls={id} onClick={() => setOpen(value => !value)}>
      Filtres{activeCount > 0 ? ` (${activeCount})` : ""}
    </button>
    <div id={id} className="order-filter-fields" data-open={open}>
      {children}
    </div>
  </>;
}
