import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="quiet-button page-back" href={href}><ArrowLeft size={16} aria-hidden="true" />{children}</Link>;
}

export function OrderReference({ reference }: { reference: string }) {
  if (!/^SF-[0-9A-F]{32}$/.test(reference)) return <span className="order-reference">{reference}</span>;
  return <span className="order-reference" title={reference}>
    <span aria-hidden="true">{"SF-…" + reference.slice(-8)}</span>
    <span className="sr-only">{reference}</span>
  </span>;
}
