import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/PageHeader";
import { FerryNextBanner } from "@/components/ferries/FerryNextBanner";
import { FerryScheduleTables } from "@/components/ferries/FerryScheduleTables";
import { faqPageJsonLd, buildPageShareMetadata } from "@/lib/seo";
import {
  FERRY_SCHEDULE_DESCRIPTION,
  FERRY_SCHEDULE_TITLE,
} from "@/lib/seo-ctr";

/**
 * Grille embarquée (copie GitHub). Aremiti Express vient de la base Aremiti.
 * Tauati Ferry et Vaeara'i viennent de horaires-tahiti.com.
 * Le bandeau « prochain départ » se calcule dans le navigateur, heure de Tahiti.
 * Pas de fonction à la requête.
 */
export const dynamic = "force-static";

const FAQ = [
  {
    question: "Quels sont les horaires ferry Tahiti Moorea ?",
    answer:
      "Aremiti Express est repris de la base horaire Aremiti. Tauati Ferry et Vaeara'i sont repris de horaires-tahiti.com. Les deux sens, du lundi au dimanche. La date de chaque relevé est indiquée sous la grille.",
  },
  {
    question: "À quelle heure sont affichés les prochains ferries ?",
    answer:
      "Les prochains départs sont calculés dans le navigateur sur l'horloge de Tahiti (UTC−10), à partir de cette grille embarquée.",
  },
] as const;

export const metadata: Metadata = buildPageShareMetadata({
  title: FERRY_SCHEDULE_TITLE,
  description: FERRY_SCHEDULE_DESCRIPTION,
  path: "/horaires-ferry",
});

export default function HorairesFerryPage() {
  return (
    <>
      <JsonLd data={faqPageJsonLd([...FAQ])} />
      <PageHeader
        badge="Ferry"
        title="Horaires ferry Tahiti Moorea"
        description="Aremiti Express vient de la base Aremiti. Tauati Ferry et Vaeara'i viennent de horaires-tahiti.com. Les deux sens, toute la semaine."
        variant="ocean"
      />
      <Container className="space-y-8 py-10 sm:py-14">
        <FerryNextBanner />
        <p className="text-sm text-ocean-700">
          <Link href="/app/ferries" className="font-semibold text-lagon-700 hover:underline">
            Appli ferries
          </Link>
          {" "}
          — prochains départs, horaires des trois compagnies et annonces, à l&apos;heure de Tahiti.
        </p>
        <FerryScheduleTables />
      </Container>
    </>
  );
}
