"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeftRight, Bell, ChevronDown, ChevronLeft, ChevronRight, CircleUserRound, House, LayoutDashboard, ListOrdered, Mail, Menu,
  Search, Settings2, ShieldCheck, Truck, Wallet, X } from "lucide-react";
import { LogoutButton } from "@/components/auth-controls";
import { membershipRoles } from "@/lib/auth/roles";
import { fr } from "@/lib/ui/fr";
import { Brand } from "./brand";
import { ThemeToggle } from "./theme-toggle";

type Role = "MERCHANT" | "AGENT" | "DRIVER" | "ADMIN";
const nav = fr.navigation;
const sidebarStorageKey = "sellflow-sidebar";

function readSidebarPreference() {
  try { return localStorage.getItem(sidebarStorageKey) === "collapsed"; }
  catch { return false; }
}

function subscribeToSidebar(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function WorkspaceShell({ children, role, home, name, account, unread }: {
  children: ReactNode; role: Role; home: string; name: string; account: string; unread: number;
}) {
  const pathname = usePathname();
  const query = useSearchParams();
  const savedCollapsed = useSyncExternalStore(subscribeToSidebar, readSidebarPreference, () => false);
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null);
  const collapsed = sidebarOverride ?? savedCollapsed;
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobile = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function closeOnResize(event: MediaQueryListEvent) { if (event.matches) mobile.current?.close(); }
    const desktop = window.matchMedia("(min-width: 1024px)");
    desktop.addEventListener("change", closeOnResize);
    return () => desktop.removeEventListener("change", closeOnResize);
  }, []);

  const merchant = role === "MERCHANT";
  const admin = role === "ADMIN";
  const driver = role === "DRIVER";
  const entries = admin ? [{ href: home, label: nav.admin, Icon: ShieldCheck }]
    : driver ? [{ href: home, label: "Mes livraisons", Icon: Truck }] : [
    { href: home, label: nav.workspace, Icon: House },
    ...(merchant ? [{ href: `${home}/pilotage`, label: nav.dashboard, Icon: LayoutDashboard }] : []),
    { href: `${home}/commandes`, label: nav.orders, Icon: ListOrdered },
    ...(merchant ? [
      { href: `${home}/livraisons`, label: nav.shipping, Icon: Truck },
      { href: `${home}/finances`, label: nav.finance, Icon: Wallet },
      { href: `${home}/notifications`, label: nav.notifications, Icon: Bell },
      { href: `${home}/messages`, label: nav.messages, Icon: Mail },
      { href: `${home}/gestion`, label: nav.settings, Icon: Settings2 },
    ] : []),
  ];
  const links = (drawer: boolean) => <nav aria-label={nav.main} className="shell-links">
    {entries.map(({ href, label, Icon }) => {
      const active = pathname === href || (href !== home && pathname.startsWith(href + "/"))
        || (label === nav.settings && pathname.startsWith(home + "/boutiques/"));
      return <Link key={href} href={href} aria-label={label} title={label} aria-current={active ? "page" : undefined}
        onClick={drawer ? () => mobile.current?.close() : undefined}>
        <Icon size={19} aria-hidden="true" /><span className="shell-link-label">{label}</span>
      </Link>;
    })}
  </nav>;

  return <div className="workspace-shell" data-collapsed={collapsed}>
    <a className="skip-link" href="#contenu">{nav.skip}</a>
    <aside className="shell-sidebar">
      <Brand href={home} />
      <p className="shell-space" title={name}>{name}</p>
      {links(false)}
      <button type="button" className="icon-button shell-collapse" aria-expanded={!collapsed}
        aria-label={collapsed ? nav.expand : nav.collapse} title={collapsed ? nav.expand : nav.collapse} onClick={() => {
          setSidebarOverride(!collapsed);
          try { localStorage.setItem(sidebarStorageKey, collapsed ? "expanded" : "collapsed"); } catch { /* Storage may be unavailable. */ }
        }}>{collapsed ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}</button>
    </aside>
    <div className="shell-body">
      <header className="shell-topbar">
        <button type="button" className="icon-button shell-open" aria-label={nav.open} aria-expanded={mobileOpen} aria-controls="sellflow-mobile-nav"
          onClick={() => { mobile.current?.showModal(); setMobileOpen(true); }}><Menu size={23} /></button>
        {!driver && <form className="shell-search" role="search" action={admin ? home : `${home}/commandes`} key={`${pathname}:${query.get("q") ?? ""}`}>
          <label className="sr-only" htmlFor="workspace-search">{admin ? "Rechercher dans les entreprises" : nav.search}</label>
          <input id="workspace-search" type="search" name="q" maxLength={120} placeholder={admin ? "Nom de l’entreprise" : nav.searchHint}
            defaultValue={query.get("q") ?? ""} />
          <button type="submit" aria-label={admin ? "Rechercher une entreprise" : nav.search} className="icon-button"><Search size={19} /></button>
        </form>}
        <div className="shell-tools">
          {merchant && <Link href={`${home}/notifications`} className="icon-button notification-icon"
            aria-label={`${nav.notifications}, ${unread} non ${unread === 1 ? "lue" : "lues"}`}>
            <Bell size={20} />{unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
          </Link>}
          <ThemeToggle />
          <details className="profile-menu" onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
            <summary className="icon-button" aria-label={nav.profile}><CircleUserRound size={21} /><ChevronDown size={13} className="hidden sm:block" /></summary>
            <div className="profile-popover">
              <strong>{account}</strong>
              <span className="status-badge">{admin ? "Administrateur" : membershipRoles[role]}</span>
              {!admin && <Link className="secondary-button profile-switch" href="/espaces">
                <ArrowLeftRight size={16} aria-hidden="true" />{nav.spaces}
              </Link>}
              <LogoutButton />
            </div>
          </details>
        </div>
      </header>
      {children}
    </div>
    <dialog id="sellflow-mobile-nav" ref={mobile} className="mobile-drawer" aria-label={nav.main} onClose={() => setMobileOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) mobile.current?.close(); }}>
      <div className="mobile-drawer-content">
        <div className="management-actions management-between">
          <Brand href={home} />
          <button type="button" className="icon-button" autoFocus aria-label={nav.close} onClick={() => mobile.current?.close()}><X size={23} /></button>
        </div>
        <p className="shell-space">{name}</p>
        {links(true)}
      </div>
    </dialog>
  </div>;
}
