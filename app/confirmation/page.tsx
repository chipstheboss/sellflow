import type { Metadata } from "next";
import { PublicConfirmation } from "@/components/public-confirmation";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = {
  title: "Confirmation de commande · SellFlow",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ConfirmationPage() {
  return <main className="confirmation-page">
    <div className="management-actions management-between"><Brand /><ThemeToggle /></div>
    <PublicConfirmation />
  </main>;
}
