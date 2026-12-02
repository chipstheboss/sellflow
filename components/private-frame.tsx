import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "./auth-controls";

export function PrivateFrame({ title, children, showLogout = true }: {
  title: string; children: ReactNode; showLogout?: boolean;
}) {
  return (
    <main className="private-frame">
      <header className="private-header">
        <Link href="/accueil" className="brand-lockup"><span className="brand-mark">S</span>SellFlow</Link>
        {showLogout && <LogoutButton />}
      </header>
      <div className="private-content">
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
