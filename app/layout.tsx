import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConfirmationProvider } from "@/components/ui/confirmation";
import "./globals.css";

export const metadata: Metadata = {
  title: "SellFlow",
  description: "Gestion des commandes avec paiement à la livraison.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `
        try {
          var theme = localStorage.getItem('sellflow-theme');
          if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
          document.documentElement.dataset.theme = theme;
        } catch {}
      ` }} /></head>
      <body className="antialiased"><ConfirmationProvider>{children}</ConfirmationProvider></body>
    </html>
  );
}
