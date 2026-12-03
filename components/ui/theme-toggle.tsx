"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { fr } from "@/lib/ui/fr";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () => setDark(document.documentElement.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const label = dark ? fr.theme.light : fr.theme.dark;
  return <button type="button" className="icon-button" aria-label={label} title={label} onClick={() => {
    const value = dark ? "light" : "dark";
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem("sellflow-theme", value); } catch { /* Storage can be blocked by the browser. */ }
  }}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>;
}
