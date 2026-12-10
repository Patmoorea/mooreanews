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
 * Grille embarquée au build (data/ferries-schedules.json).
 * Le bandeau « prochain départ » se calcule dans le navigateur, heure de Tahiti.
 * Pas de fonction à la requête.
 */
export const dynamic = "force-static";

const FAQ = [
  {
    question: "Quels sont les horaires ferry Tahiti Moorea ?",
    answer:
      "La page reprend les départs Aremiti Express, Tauati Ferry et Vaeara'i publiés par horaires-tahiti.com, de Papeete vers Moorea et de Moorea vers Papeete, du lundi au dimanche.",
  },
  {
    question: "À quelle heure sont affichés les prochains ferries ?",
    answer:
      "Les prochains départs sont calculés dans le navigateur sur l'horloge de Tahiti (UTC−10), à partir de la grille horaires-tahiti.com embarquée sur MooreaNews.",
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
        description="Départs Papeete ↔ Moorea repris de horaires-tahiti.com : Aremiti Express, Tauati Ferry et Vaeara'i, dans les deux sens, pour la semaine."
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
