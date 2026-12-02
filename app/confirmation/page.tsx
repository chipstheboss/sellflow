import type { Metadata } from "next";
import { PublicConfirmation } from "@/components/public-confirmation";

export const metadata: Metadata = {
  title: "Confirmation de commande · SellFlow",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ConfirmationPage() {
  return <main className="confirmation-page">
    <div className="brand-lockup"><span className="brand-mark">S</span>SellFlow</div>
    <PublicConfirmation />
  </main>;
}
