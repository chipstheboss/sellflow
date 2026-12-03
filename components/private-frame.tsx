import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "./auth-controls";

export function PrivateFrame({ title, children, showLogout = true, wide = false }: {
  title: string; children: ReactNode; showLogout?: boolean; wide?: boolean;
}) {
  return (
    <main className="private-frame">
      <header className="private-header">
        <Link href="/accueil" className="brand-lockup"><span className="brand-mark">S</span>SellFlow</Link>
        {showLogout && <LogoutButton />}
      </header>
      <div className={wide ? "private-content !max-w-[90rem]" : "private-content"}>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
