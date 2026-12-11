"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ship } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { aremitiShipName } from "@/lib/aremiti-vessel";
import { ferryBookingUrl } from "@/lib/constants";
import bundledRaw from "../../../data/ferry-companies.json";
import {
  DAY_KEYS,
  FERRY_COMPANY_IDS,
  type DayKey,
  FERRY_COMPANY_NAMES,
  TAUATI_LIMITED_NOTE,
  addIsoDays,
  asSnapshot,
  disruptionFromStatus,
  disruptionLabel,
  formatIsoDate,
  formatIsoWeekday,
  formatMinutesUntil,
  formatSailTime,
  formatTahitiInstant,
  loadCompanyBlocks,
  mergeSnapshot,
  sailDirectionTitle,
  tahitiCivil,
  tauatiGrids,
  upcomingSails,
  type CompanyBlock,
  type DayDirections,
  type FerryCompanyId,
  type FerrySnapshot,
  type SailDirection,
  type ScheduledTrip,
  type TauatiGrid,
  type UpcomingSail,
} from "@/lib/ferry-companies";

const BUNDLED = asSnapshot(bundledRaw);

function shownVessel(
  companyId: FerryCompanyId,
  vessel: string | undefined,
): string | undefined {
  if (companyId !== "aremiti") return vessel;
  return aremitiShipName(vessel) ?? undefined;
}

export function FerryCompaniesApp() {
  const [live, setLive] = useState<Partial<Record<FerryCompanyId, CompanyBlock>>>({});
  const [now, setNow] = useState<Date | null>(null);
  const [companyId, setCompanyId] = useState<FerryCompanyId>("aremiti");
  const [weekMonday, setWeekMonday] = useState<string | null>(null);

  const snapshot = useMemo(
    () => mergeSnapshot(BUNDLED, live, BUNDLED.generatedAt),
    [live],
  );

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancel = false;
    const run = () => {
      loadCompanyBlocks(new Date())
        .then((updates) => {
          if (!cancel) setLive(updates);
        })
        .catch(() => {
          /* la copie embarquée reste affichée */
        });
    };
    run();
    const id = window.setInterval(run, 10 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancel = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const civil = now ? tahitiCivil(now) : null;
  const sails = now ? upcomingSails(snapshot, now) : [];
  const notices = FERRY_COMPANY_IDS.flatMap((id) => {
    const block = snapshot.companies[id];
    if (!block?.notices || block.notices.length === 0) return [];
    return block.notices.map((notice) => ({ id, name: block.name, notice }));
  }).sort((a, b) => b.notice.dateMs - a.notice.dateMs);

  return (
    <div className="min-h-screen bg-gradient-to-b from-ocean-900 to-ocean-950 text-white">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-ocean-900/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Link href="/app" className="flex items-center gap-2">
            <Logo size={36} className="rounded-full ring-2 ring-lagon-400/50" />
            <span className="font-display text-lg">
              Moorea<span className="text-lagon-300">News</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/horaires-ferry"
              className="hidden text-xs font-semibold text-lagon-200 hover:text-white sm:inline"
            >
              Page horaires
            </Link>
            <Link
              href="/"
              className="rounded-full bg-lagon-600 px-3 py-1.5 text-xs font-semibold hover:bg-lagon-500"
            >
              Site complet
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 pb-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-lagon-200">
            Tahiti ↔ Moorea
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl">Ferries</h1>
          <p className="mt-2 max-w-2xl text-sm text-ocean-200">
            Aremiti Express, Tauati Ferry et Vaeara&apos;i. Les prochains départs
            sont calculés à l&apos;heure de Tahiti.
          </p>
        </div>

        <NextDepartures sails={sails} ready={now != null} />

        {notices.length > 0 && (
          <section aria-labelledby="ferry-notices-title" className="space-y-3">
            <h2 id="ferry-notices-title" className="font-display text-2xl">
              Infos des compagnies
            </h2>
            {notices.map(({ id, name, notice }) => (
              <article
                key={`${id}-${notice.dateMs}`}
                className="rounded-3xl bg-white p-4 text-ocean-950 sm:p-5"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-lagon-700">
                  {name}
                </p>
                <h3 className="mt-1 font-display text-xl">{notice.title}</h3>
                <p className="mt-1 text-xs text-ocean-500">
                  {formatTahitiInstant(new Date(notice.dateMs).toISOString())}{" "}
                  (heure de Tahiti)
                </p>
                {notice.text && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ocean-800">
                    {notice.text}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}

        <section aria-labelledby="ferry-grids-title" className="space-y-4">
          <h2 id="ferry-grids-title" className="font-display text-2xl">
            Tous les horaires
          </h2>
          <div role="tablist" aria-label="Compagnies" className="flex gap-2 overflow-x-auto pb-1">
            {FERRY_COMPANY_IDS.map((id) => {
              const selected = id === companyId;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setCompanyId(id);
                    setWeekMonday(null);
                  }}
                  className={
                    selected
                      ? "shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ocean-900"
                      : "shrink-0 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white"
                  }
                >
                  {FERRY_COMPANY_NAMES[id]}
                </button>
              );
            })}
          </div>
          <CompanyPanel
            snapshot={snapshot}
            companyId={companyId}
            isoDate={civil?.isoDate ?? null}
            todayKey={civil?.dayKey ?? null}
            weekMonday={weekMonday}
            onWeekMonday={setWeekMonday}
            sails={sails}
          />
        </section>

        <p className="text-xs leading-relaxed text-ocean-300">
          Appli web MooreaNews, ajoutable à l&apos;écran d&apos;accueil depuis le
          menu du navigateur. Les annonces et les horaires Aremiti Express et
          Vaeara&apos;i sont relus dans votre navigateur. Tauati Ferry suit les
          affiches de sa page horaires.
        </p>
      </main>
    </div>
  );
}

function NextDepartures({
  sails,
  ready,
}: {
  sails: UpcomingSail[];
  ready: boolean;
}) {
  return (
    <section
      aria-labelledby="ferry-next-title"
      className="rounded-3xl bg-gradient-to-br from-ocean-800 to-lagon-800 p-5 sm:p-6"
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-lagon-100">
        <Ship size={16} aria-hidden />
        <h2 id="ferry-next-title">Prochains départs</h2>
      </div>
      {!ready ? (
        <p className="mt-4 text-sm text-ocean-100">Calcul à l&apos;heure de Tahiti…</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <DirectionNext
            direction="moorea-tahiti"
            sails={sails.filter((sail) => sail.direction === "moorea-tahiti")}
          />
          <DirectionNext
            direction="tahiti-moorea"
            sails={sails.filter((sail) => sail.direction === "tahiti-moorea")}
          />
        </div>
      )}
    </section>
  );
}

function DirectionNext({
  direction,
  sails,
}: {
  direction: SailDirection;
  sails: UpcomingSail[];
}) {
  return (
    <div className="rounded-2xl bg-white/10 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-lagon-100">
        {sailDirectionTitle(direction)}
      </h3>
      {sails.length === 0 ? (
        <p className="mt-3 text-sm text-ocean-100">Aucun prochain départ publié.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {sails.map((sail) => (
            <li key={`${sail.companyId}-${sail.direction}`}>
              <p className="text-sm text-lagon-100">
                {sail.companyId === "aremiti"
                  ? (aremitiShipName(sail.vessel) ?? sail.companyName)
                  : sail.companyName}
              </p>
              <p className="font-sans text-3xl font-semibold leading-none tracking-tight">
                {formatSailTime(sail.time)}
              </p>
              <p className="mt-1 text-sm text-ocean-100">
                {sail.laterDay ? formatIsoWeekday(sail.isoDate) : "Aujourd'hui"}
                {" · "}
                {formatMinutesUntil(sail.minutesUntil)}
              </p>
              {sail.note && <p className="mt-1 text-xs text-soleil-200">{sail.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CompanyPanel({
  snapshot,
  companyId,
  isoDate,
  todayKey,
  weekMonday,
  onWeekMonday,
  sails,
}: {
  snapshot: FerrySnapshot;
  companyId: FerryCompanyId;
  isoDate: string | null;
  todayKey: DayKey | null;
  weekMonday: string | null;
  onWeekMonday: (monday: string) => void;
  sails: UpcomingSail[];
}) {
  const block = snapshot.companies[companyId];
  const bundled = BUNDLED.companies[companyId];
  if (!block) return null;

  return (
    <div role="tabpanel" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href={ferryBookingUrl(block.name)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
        >
          Billetterie {block.name}
        </a>
      </div>

      {companyId === "tauati" ? (
        <TauatiPanel
          block={block}
          isoDate={isoDate}
          todayKey={todayKey}
          weekMonday={weekMonday}
          onWeekMonday={onWeekMonday}
          sails={sails}
        />
      ) : (
        <WeekPanel
          block={block}
          isoDate={isoDate}
          weekMonday={weekMonday}
          onWeekMonday={onWeekMonday}
          sails={sails}
        />
      )}

      <SourceLine block={block} bundledFetchedAt={bundled?.fetchedAt} />
    </div>
  );
}

function WeekPanel({
  block,
  isoDate,
  weekMonday,
  onWeekMonday,
  sails,
}: {
  block: CompanyBlock;
  isoDate: string | null;
  weekMonday: string | null;
  onWeekMonday: (monday: string) => void;
  sails: UpcomingSail[];
}) {
  const weeks = block.weeks ?? [];
  if (weeks.length === 0) return null;
  const containing = isoDate
    ? weeks.find(
        (week) => isoDate >= week.monday && isoDate <= addIsoDays(week.monday, 6),
      )
    : undefined;
  const monday =
    (weekMonday && weeks.some((week) => week.monday === weekMonday)
      ? weekMonday
      : containing?.monday) ?? weeks[0]?.monday;
  const week = weeks.find((item) => item.monday === monday) ?? weeks[0];
  if (!week) return null;

  return (
    <div className="space-y-4">
      {weeks.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {weeks.map((item) => {
            const selected = item.monday === week.monday;
            return (
              <button
                key={item.monday}
                type="button"
                aria-pressed={selected}
                onClick={() => onWeekMonday(item.monday)}
                className={
                  selected
                    ? "shrink-0 rounded-full bg-lagon-500 px-3 py-1.5 text-xs font-semibold text-white"
                    : "shrink-0 rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold"
                }
              >
                Semaine du {formatIsoDate(item.monday)}
              </button>
            );
          })}
        </div>
      )}
      {week.source === "posters" && (
        <p className="text-sm text-ocean-100">
          Cette semaine n&apos;est pas dans la base. Horaires repris de l&apos;affiche
          officielle.
        </p>
      )}
      {week.source === "mixed" && (
        <p className="text-sm text-ocean-100">
          Un sens manque dans la base. Ce sens est repris de l&apos;affiche officielle.
        </p>
      )}
      {DAY_KEYS.map((dayKey, index) => {
        const day = week.days[dayKey];
        if (!day) return null;
        const date = addIsoDays(week.monday, index);
        return (
          <DayCard
            key={dayKey}
            companyId={block.id}
            date={date}
            today={isoDate === date}
            day={day}
            sails={sails}
          />
        );
      })}
      {block.id === "tauati" && <LimitedNote days={Object.values(week.days)} />}
    </div>
  );
}

function LimitedNote({ days }: { days: DayDirections[] }) {
  const hasLimited = days.some((day) =>
    [...(day.fromTahiti ?? []), ...(day.fromMoorea ?? [])].some(
      (trip) => trip.note === TAUATI_LIMITED_NOTE,
    ),
  );
  if (!hasLimited) return null;
  return <p className="text-xs text-ocean-200">* {TAUATI_LIMITED_NOTE}</p>;
}

function TauatiPanel({
  block,
  isoDate,
  todayKey,
  weekMonday,
  onWeekMonday,
  sails,
}: {
  block: CompanyBlock;
  isoDate: string | null;
  todayKey: DayKey | null;
  weekMonday: string | null;
  onWeekMonday: (monday: string) => void;
  sails: UpcomingSail[];
}) {
  const weeks = block.weeks ?? [];
  if (weeks.length > 0) {
    return (
      <WeekPanel
        block={block}
        isoDate={isoDate}
        weekMonday={weekMonday}
        onWeekMonday={onWeekMonday}
        sails={sails}
      />
    );
  }

  const posters = block.posters ?? [];
  const grids = tauatiGrids(posters, isoDate);
  const gridUrls = new Set(grids.map((grid) => grid.url));
  const imagesOnly = posters.filter((poster) => !gridUrls.has(poster.url));
  const ordered = [...grids].sort((a, b) => Number(b.inForce) - Number(a.inForce));

  return (
    <div className="space-y-4">
      {posters.map((poster) => (
        <figure key={poster.url} className="overflow-hidden rounded-3xl bg-white">
          {/* Image officielle hébergée par Tauati Ferry : pas d'optimisation Vercel. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={poster.url}
            alt={`Affiche des horaires Tauati Ferry : ${poster.label}`}
            className="h-auto w-full"
          />
          <figcaption className="px-4 py-3 text-sm text-ocean-700">
            {poster.label}
          </figcaption>
        </figure>
      ))}
      {ordered.map((grid) => (
        <TauatiGridCard
          key={grid.url}
          grid={grid}
          sails={sails}
          known={isoDate != null}
          todayKey={todayKey}
        />
      ))}
      {imagesOnly.map((poster) => (
        <p key={poster.url} className="text-sm text-ocean-200">
          {poster.label} : seule l&apos;affiche officielle est affichée. La grille
          chiffrée n&apos;est pas reprise tant que cette image n&apos;a pas été relue.
        </p>
      ))}
    </div>
  );
}

function TauatiGridCard({
  grid,
  sails,
  known,
  todayKey,
}: {
  grid: TauatiGrid;
  sails: UpcomingSail[];
  known: boolean;
  todayKey: DayKey | null;
}) {
  const until = grid.appliesUntil.startsWith("9999")
    ? null
    : formatIsoDate(addIsoDays(grid.appliesUntil, -1));
  const hasLimited = DAY_KEYS.some((dayKey) => {
    const day = grid.days[dayKey];
    return [...(day.fromTahiti ?? []), ...(day.fromMoorea ?? [])].some(
      (trip) => trip.note === TAUATI_LIMITED_NOTE,
    );
  });

  return (
    <div className="space-y-3">
      <p className="text-sm text-ocean-100">
        Grille lue sur l&apos;affiche « {grid.label} »
        {until
          ? `, du ${formatIsoDate(grid.appliesFrom)} au ${until}`
          : `, à partir du ${formatIsoDate(grid.appliesFrom)}`}
        .
        {known && grid.inForce ? " En vigueur aujourd'hui." : ""}
      </p>
      {DAY_KEYS.map((dayKey) => (
        <DayCard
          key={`${grid.url}-${dayKey}`}
          companyId="tauati"
          date={dayKey}
          today={known && grid.inForce && todayKey === dayKey}
          day={grid.days[dayKey]}
          sails={known && grid.inForce ? sails : []}
          heading={dayKey}
        />
      ))}
      {hasLimited && (
        <p className="text-xs text-ocean-200">* {TAUATI_LIMITED_NOTE}</p>
      )}
    </div>
  );
}

function DayCard({
  companyId,
  date,
  today,
  day,
  sails,
  heading,
}: {
  companyId: FerryCompanyId;
  date: string;
  today: boolean;
  day: DayDirections;
  sails: UpcomingSail[];
  heading?: string;
}) {
  return (
    <section
      className={
        today
          ? "rounded-3xl bg-white p-4 text-ocean-950 ring-2 ring-lagon-300 sm:p-5"
          : "rounded-3xl bg-white p-4 text-ocean-950 sm:p-5"
      }
    >
      <h3 className="font-display text-xl capitalize">
        {heading ?? formatIsoWeekday(date)}
        {today ? " · aujourd'hui" : ""}
      </h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <TripList
          companyId={companyId}
          direction="moorea-tahiti"
          date={date}
          trips={day.fromMoorea}
          sails={sails}
        />
        <TripList
          companyId={companyId}
          direction="tahiti-moorea"
          date={date}
          trips={day.fromTahiti}
          sails={sails}
        />
      </div>
    </section>
  );
}

function TripList({
  companyId,
  direction,
  date,
  trips,
  sails,
}: {
  companyId: FerryCompanyId;
  direction: SailDirection;
  date: string;
  trips: ScheduledTrip[] | undefined;
  sails: UpcomingSail[];
}) {
  if (!trips) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-ocean-600">
        {sailDirectionTitle(direction)}
      </h4>
      {trips.length === 0 ? (
        <p className="mt-2 text-sm text-ocean-500">Aucun départ publié.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {trips.map((trip) => {
            const disruption = disruptionFromStatus(trip.status);
            const next = sails.some(
              (sail) =>
                sail.companyId === companyId &&
                sail.direction === direction &&
                sail.time === trip.time &&
                (sail.isoDate === date || sail.dayKey === date),
            );
            const vessel = shownVessel(companyId, trip.vessel);
            return (
              <li key={`${direction}-${trip.time}`} className="text-sm">
                <span className={disruption === "cancelled" ? "font-sans line-through" : "font-sans font-semibold"}>
                  {formatSailTime(trip.time)}
                  {trip.note ? "*" : ""}
                </span>
                {trip.nouveau && (
                  <span className="ml-2 rounded-full bg-lagon-100 px-2 py-0.5 text-[10px] font-bold uppercase text-lagon-800">
                    nouveau
                  </span>
                )}
                {disruption && (
                  <span className="ml-2 rounded-full bg-tiare-100 px-2 py-0.5 text-[10px] font-bold uppercase text-tiare-800">
                    {disruptionLabel(disruption)}
                  </span>
                )}
                {next && (
                  <span className="ml-2 rounded-full bg-ocean-800 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    Prochain
                  </span>
                )}
                {vessel && (
                  <span className="mt-0.5 block text-xs text-ocean-500">{vessel}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SourceLine({
  block,
  bundledFetchedAt,
}: {
  block: CompanyBlock;
  bundledFetchedAt?: string;
}) {
  const fromBrowser = Boolean(bundledFetchedAt && bundledFetchedAt !== block.fetchedAt);
  return (
    <p className="text-xs leading-relaxed text-ocean-300">
      {block.name}. Source : {block.sourceLabel}.{" "}
      <a
        href={block.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-white/30 underline-offset-2"
      >
        {block.sourceLabel.startsWith("Calendrier") ? "Calendrier" : "Page horaires"}
      </a>
      {block.publicSite && block.publicSite !== block.sourceUrl && (
        <>
          {" · "}
          <a
            href={block.publicSite}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-white/30 underline-offset-2"
          >
            Site {block.name}
          </a>
        </>
      )}
      {block.pageModifiedAt && (
        <>
          {" "}
          Page mise à jour le {formatTahitiInstant(block.pageModifiedAt)} (heure de
          Tahiti).
        </>
      )}{" "}
      {fromBrowser
        ? `Relevé dans votre navigateur le ${formatTahitiInstant(block.fetchedAt)} (heure de Tahiti).`
        : `Copie du ${formatTahitiInstant(block.fetchedAt)} (heure de Tahiti).`}
    </p>
  );
}
