import { Boxes } from "lucide-react";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link href={href} className="brand-lockup" aria-label="SellFlow">
    <span className="brand-mark"><Boxes size={19} aria-hidden="true" /></span>
    <span className="brand-name">SellFlow</span>
  </Link>;
}
