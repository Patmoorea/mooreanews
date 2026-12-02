import type { Metadata } from "next";
import Link from "next/link";
import { buildPageShareMetadata } from "@/lib/seo";
import {
  INFO_CTR_LINKS,
  SANTE_GARDE_DESCRIPTION,
  SANTE_GARDE_TITLE,
} from "@/lib/seo-ctr";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/PageHeader";
import { HealthOnCallPanel } from "@/components/health/HealthOnCallPanel";
import { AdSlot } from "@/components/ads/AdSlot";
import { getHealthOnCall } from "@/lib/health-on-call";
import { COPPF_MEDECINS_GARDE_URL } from "@/lib/garde-ordre-pharmaciens";
import { MOOREA_PHARMACIES } from "@/data/pharmacies-moorea";

/**
 * Repli ISR 1 h. Le cron garde invalide cette page (revalidatePath) à chaque publication,
 * y compris le passage férié → week-end.
 */
export const revalidate = 3600;

export const metadata: Metadata = buildPageShareMetadata({
  title: SANTE_GARDE_TITLE,
  description: SANTE_GARDE_DESCRIPTION,
  path: "/sante-garde",
  imageUrl: "/brand/banner.png",
  absoluteTitle: true,
});

export default async function SanteGardePage() {
  const data = await getHealthOnCall();
  const hopitalFiche = INFO_CTR_LINKS.find((link) => link.slug === "hopital-afareaitu");

  return (
    <>
      <PageHeader
        badge="Santé"
        title={SANTE_GARDE_TITLE}
        description={SANTE_GARDE_DESCRIPTION}
      />
      <AdSlot slotId="sante-garde-mid" fullBleed />
      <Container className="pb-16">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-ocean-700 hover:text-tiare-700 mb-8"
        >
          <ArrowLeft size={14} />
          Retour à l&apos;accueil
        </Link>
        <HealthOnCallPanel data={data} variant="page" />
        <section className="mt-10">
          <h2 className="font-display text-2xl text-ocean-950">Les pharmacies de Moorea</h2>
          <p className="mt-1 text-sm text-ocean-600 max-w-2xl">
            Horaires habituels. La pharmacie de garde du week-end est mise en avant
            seulement quand une annonce cite le samedi et le dimanche en cours.
          </p>
          <ul className="mt-4 grid gap-4 lg:grid-cols-3">
            {MOOREA_PHARMACIES.map((pharmacy) => {
              const onDuty = data.onDutyPharmacy?.name === pharmacy.name;
              const fiche = INFO_CTR_LINKS.find((link) => link.slug === pharmacy.infoSlug);
              return (
                <li
                  key={pharmacy.id}
                  className={
                    onDuty
                      ? "rounded-2xl border-2 border-tiare-500 bg-tiare-50 p-4 shadow-sm"
                      : "rounded-2xl border border-ocean-100 bg-white p-4"
                  }
                >
                  {onDuty ? (
                    <p className="text-xs font-bold uppercase tracking-wide text-tiare-700">
                      De garde ce week-end
                    </p>
                  ) : null}
                  <h3 className="font-semibold text-ocean-950">{pharmacy.name}</h3>
                  <p className="mt-1 text-sm text-ocean-700">{pharmacy.address}</p>
                  <a href={pharmacy.phoneHref} className="mt-2 inline-block font-bold text-tiare-600">
                    {pharmacy.phone}
                  </a>
                  <p className="mt-2 text-sm text-ocean-800">{pharmacy.hoursLabel}</p>
                  {fiche ? (
                    <Link
                      href={fiche.href}
                      className="mt-3 inline-block text-sm font-semibold text-tiare-700 underline"
                    >
                      {fiche.label}
                    </Link>
                  ) : null}
                  <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ocean-500">
                    {pharmacy.sources.map((source) => (
                      <a
                        key={source.href}
                        href={source.href}
                        className="underline"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {source.label}
                      </a>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>
          {hopitalFiche ? (
            <p className="mt-4">
              <Link href={hopitalFiche.href} className="text-sm font-semibold text-tiare-700 underline">
                {hopitalFiche.label}
              </Link>
            </p>
          ) : null}
        </section>
        <p className="mt-8 text-xs text-ocean-500 max-w-2xl">
          Médecin :{" "}
          <a
            href={COPPF_MEDECINS_GARDE_URL}
            className="underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            tableau de l&apos;Ordre des médecins
          </a>
          . Pharmacie de garde : commune de Moorea-Maiao ou autre source citée, quand elle est publiée.
        </p>
      </Container>
    </>
  );
}
