import Link from "next/link";
import { FileQuestion, ShieldAlert } from "lucide-react";
import { fr } from "@/lib/ui/fr";
import { Brand } from "./brand";
import { ThemeToggle } from "./theme-toggle";

export function ErrorScreen({ code }: { code: 403 | 404 }) {
  const { errors } = fr;
  const Icon = code === 403 ? ShieldAlert : FileQuestion;
  return <main className="error-screen">
    <header><Brand /><ThemeToggle /></header>
    <section className="error-card">
      <div className="dialog-icon"><Icon size={25} /></div>
      <p className="text-sm font-semibold text-muted">{code}</p>
      <h1>{code === 403 ? errors.forbidden : errors.missing}</h1>
      <p>{code === 403 ? errors.forbiddenText : errors.missingText}</p>
      <div className="management-actions">
        <Link className="primary-button" href="/accueil">{errors.account}</Link>
        <Link className="secondary-button" href="/">{errors.home}</Link>
      </div>
    </section>
  </main>;
}
