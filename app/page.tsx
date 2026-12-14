import { ServiceStatusLink } from "@/components/service-status-link";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { fr } from "@/lib/ui/fr";
import { ArrowDown, ArrowUpRight, CheckCircle2, Truck, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import preparation from "../public/sellflow-preparation.png";

export default function Home() {
  const copy = fr.landing;
  const features = [
    { title: copy.confirm, text: copy.confirmText, Icon: CheckCircle2 },
    { title: copy.ship, text: copy.shipText, Icon: Truck },
    { title: copy.reconcile, text: copy.reconcileText, Icon: Wallet },
  ];
  return (
    <>
      <a className="skip-link" href="#contenu">{fr.navigation.skip}</a>
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Brand />
        <nav aria-label="Navigation du site" className="flex items-center gap-2 sm:gap-4">
          <a className="hidden text-sm font-semibold text-muted hover:text-ink sm:block" href="#fonctionnalites">{copy.features}</a>
          <Link href="/boutiques" className="text-sm font-semibold text-muted hover:text-ink">Boutiques</Link>
          <ThemeToggle />
          <Link className="secondary-button" href="/connexion">{copy.login}</Link>
        </nav>
      </header>
      <main id="contenu" tabIndex={-1} className="mx-auto grid max-w-7xl gap-8 px-4 pb-12 pt-4 sm:gap-12 sm:px-8">
        <section className="grid min-w-0 overflow-hidden rounded-[1.4rem] bg-[#142639] md:grid-cols-[1.12fr_1fr]">
          <div className="grid content-center justify-items-start gap-5 p-6 text-white sm:p-10 lg:p-14">
            <p className="text-sm font-semibold text-[#a4e8cf]">{copy.category}</p>
            <h1 className="max-w-[16ch] text-[clamp(2.25rem,5vw,4.6rem)] font-bold leading-[1.04] tracking-[-.055em]">
              <span className="sr-only">SellFlow. </span>{copy.headline}
            </h1>
            <p className="max-w-[37ch] text-base leading-relaxed text-[#d1e4e9] sm:text-lg">{copy.intro}</p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link href="/accueil" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#a5efd5] px-4 py-3 font-bold text-[#12372e] hover:bg-[#c0f7e3]">
                {copy.start}<ArrowUpRight size={18} />
              </Link>
              <a href="#fonctionnalites" className="inline-flex items-center gap-2 text-sm font-semibold text-[#dbf4ee] underline underline-offset-4">
                {copy.discover}<ArrowDown size={15} />
              </a>
            </div>
          </div>
          <div className="relative min-h-[17rem] overflow-hidden bg-[#273e43] sm:min-h-[22rem] md:min-h-[33rem]">
            <Image src={preparation} alt={copy.photo} priority fill sizes="(min-width: 1280px) 590px, (min-width: 768px) 48vw, 100vw"
              className="object-cover object-center" />
          </div>
        </section>
        <section id="fonctionnalites" className="grid scroll-mt-4 gap-4">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{copy.featureTitle}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {features.map(({ title, text, Icon }) => <article key={title} className="grid gap-3 rounded-2xl border border-edge bg-panel p-5">
              <div className="dialog-icon"><Icon size={22} /></div>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="leading-relaxed text-muted">{text}</p>
            </article>)}
          </div>
        </section>
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-edge py-4 text-sm">
          <Brand /><ServiceStatusLink />
        </footer>
      </main>
    </>
  );
}
