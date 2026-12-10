import type { Metadata } from "next";
import { FerryCompaniesApp } from "@/components/ferries/FerryCompaniesApp";

/**
 * Appli ferries : la page est statique. Les prochains départs se calculent
 * dans le navigateur. La relecture des sources publiques se fait aussi
 * dans le navigateur, sans fonction Vercel à la visite.
 */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Ferries Tahiti Moorea",
  description:
    "Prochains départs et horaires Aremiti Express, Tauati Ferry et Vaeara'i, à l'heure de Tahiti.",
  robots: { index: false, follow: false },
};

export default function FerryAppPage() {
  return <FerryCompaniesApp />;
}
