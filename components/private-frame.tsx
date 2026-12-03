import type { ReactNode } from "react";
import { LogoutButton } from "./auth-controls";
import { Brand } from "./ui/brand";
import { ThemeToggle } from "./ui/theme-toggle";

export function PrivateFrame({ title, children, showLogout = true, wide = false }: {
  title: string; children: ReactNode; showLogout?: boolean; wide?: boolean;
}) {
  return (
    <main id="contenu" className="private-frame" tabIndex={-1}>
      <header className="private-header">
        <Brand href="/accueil" />
        <div className="management-actions"><ThemeToggle />{showLogout && <LogoutButton />}</div>
      </header>
      <div className={wide ? "private-content !max-w-[90rem]" : "private-content"}>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
