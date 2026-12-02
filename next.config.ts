import type { NextConfig } from "next";

const CANONICAL_HOST = "www.mooreanews.com";

/**
 * Ancien Joomla (`index.php?option=`) et fichiers dont le nom correspond
 * à une rubrique actuelle. Tout autre `.php` part vers l'accueil.
 */
const PHP_PAGE: Record<string, string> = {
  contact: "/contact",
  actualites: "/actualites",
  news: "/actualites",
  article: "/actualites",
  articles: "/actualites",
  evenements: "/evenements",
  evenement: "/evenements",
  agenda: "/evenements",
  annonces: "/annonces",
  annonce: "/annonces",
  restaurants: "/restaurants",
  restaurant: "/restaurants",
  activites: "/activites",
  hebergements: "/hebergements",
  "infos-pratiques": "/infos-pratiques",
  "sante-garde": "/sante-garde",
  sante: "/sante-garde",
  pharmacie: "/sante-garde",
  pharmacies: "/sante-garde",
  garde: "/sante-garde",
  visiteurs: "/visiteurs",
  "a-propos": "/a-propos",
  partenaires: "/partenaires",
  associations: "/associations",
  alertes: "/alertes",
  "alertes-moorea": "/alertes-moorea",
  "bus-moorea": "/bus-moorea",
  bus: "/bus-moorea",
  "trafic-ferry": "/trafic-ferry",
  ferry: "/trafic-ferry",
  ferries: "/trafic-ferry",
  coupures: "/coupures",
  covoiturage: "/covoiturage",
  paquebots: "/paquebots",
  guides: "/guides",
  "emploi-formation": "/emploi-formation",
  emploi: "/emploi-formation",
  "vigilance-cyclone": "/vigilance-cyclone",
  signalements: "/signalements",
  telecharger: "/telecharger",
  feed: "/feed.xml",
};

const nextConfig: NextConfig = {
  serverExternalPackages: ["tesseract.js"],
  outputFileTracingIncludes: {
    "/api/garde-weekend/poster/[validFrom]": ["./src/assets/**"],
  },
  async redirects() {
    const joomla = [
      {
        source: "/:path*.php",
        has: [{ type: "query" as const, key: "option", value: "com_adsmanager" }],
        destination: "/annonces",
        statusCode: 301 as const,
      },
      {
        source: "/:path*.php",
        has: [
          { type: "query" as const, key: "option", value: "com_content" },
          { type: "query" as const, key: "view", value: "featured" },
        ],
        destination: "/",
        statusCode: 301 as const,
      },
      {
        source: "/:path*.php",
        has: [{ type: "query" as const, key: "option", value: "com_content" }],
        destination: "/actualites",
        statusCode: 301 as const,
      },
      {
        source: "/:path*.php",
        has: [{ type: "query" as const, key: "option", value: "com_users" }],
        destination: "/",
        statusCode: 301 as const,
      },
    ];
    const named = Object.entries(PHP_PAGE).flatMap(([name, destination]) => [
      { source: `/${name}.php`, destination, statusCode: 301 as const },
      { source: `/:prefix*/${name}.php`, destination, statusCode: 301 as const },
    ]);
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "mooreanews.com" }],
        destination: `https://${CANONICAL_HOST}/:path*`,
        permanent: true,
      },
      {
        source: "/actualites/feed.xml",
        destination: "/feed.xml",
        statusCode: 301,
      },
      ...joomla,
      ...named,
      { source: "/:path*.php", destination: "/", statusCode: 301 },
      { source: "/:path*.PHP", destination: "/", statusCode: 301 },
    ];
  },
  images: {
    // Pas d'optimisation Vercel (quota gratuit 5K) : images servies telles quelles.
    unoptimized: true,
    localPatterns: [
      { pathname: "/images/**" },
      { pathname: "/brand/**" },
      { pathname: "/partners/**" },
      {
        pathname: "/api/facebook-cover",
        // slug=… pour les articles mooreanews-fb-* sans cover Supabase
      },
      { pathname: "/api/garde-weekend/poster/**" },
    ],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.fbcdn.net" },
      { protocol: "https", hostname: "lookaside.fbsbx.com" },
      { protocol: "https", hostname: "**.googleusercontent.com" },
      { protocol: "https", hostname: "www.tahiti-infos.com" },
      { protocol: "https", hostname: "**.francetvinfo.fr" },
      { protocol: "https", hostname: "**.franceinfo.fr" },
      { protocol: "https", hostname: "**.presidence.pf" },
      { protocol: "https", hostname: "**.radio1.pf" },
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "www.tntvnews.pf" },
      { protocol: "https", hostname: "**.tntvnews.pf" },
      { protocol: "https", hostname: "www.ordre-pharmaciens-polynesie.com" },
      { protocol: "https", hostname: "**.ordre-pharmaciens-polynesie.com" },
    ],
  },
};

export default nextConfig;
