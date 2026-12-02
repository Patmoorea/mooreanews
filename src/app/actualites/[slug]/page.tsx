import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, Calendar, User, Tag } from "lucide-react";
import { ContentCoverImage } from "@/components/ContentCoverImage";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { resolveCoverImage } from "@/lib/cover-image";
import { ShareButtons } from "@/components/ShareButtons";
import { ArticleBodyText, publicArticleTags } from "@/components/ArticleBodyText";
import { AdSlot } from "@/components/ads/AdSlot";
import { JsonLd } from "@/components/seo/JsonLd";
import { getArticleBySlug, getArticles } from "@/lib/content";
import { formatDateFR } from "@/lib/utils";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  buildPageShareMetadata,
  DEFAULT_OG_IMAGE_PATH,
  newsArticleJsonLd,
} from "@/lib/seo";
import {
  articlePath,
  facebookPostIdFromDbSlug,
  facebookPostIdFromPublicSlug,
  isGardeArticle,
  latestGardeSlug,
  publicArticleSlug,
  rssSourceUrl,
} from "@/lib/article-url";
import type { Article } from "@/lib/content-types";

/** Résout un slug public (lisible ou ancien) vers l'article en base. */
async function resolveArticle(slug: string): Promise<Article | undefined> {
  const direct = await getArticleBySlug(slug);
  if (direct) return direct;
  const postId = facebookPostIdFromPublicSlug(slug);
  if (!postId) return undefined;
  const all = await getArticles();
  const match = all.find((a) => facebookPostIdFromDbSlug(a.slug) === postId);
  return match ? getArticleBySlug(match.slug) : undefined;
}

/**
 * Pas de délai court : un article ne change qu'à la publication ou à l'édition
 * (`revalidatePath`). `false` évite la réécriture quotidienne (~100 Ko) quand
 * un crawler repasse. Un slug nouveau est quand même généré à la première visite.
 */
export const revalidate = false;

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const articles = await getArticles();
  return articles.map((a) => ({ slug: publicArticleSlug(a) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await resolveArticle(decodeURIComponent(slug));
  if (!article) return { title: "Article introuvable" };
  const sourceCanonical = rssSourceUrl(article);
  let staleGarde = false;
  if (isGardeArticle(article)) {
    staleGarde = latestGardeSlug(await getArticles()) !== article.slug;
  }
  const cover =
    resolveCoverImage({
      image: article.image,
      category: article.category,
      slug: article.slug,
    }) ?? DEFAULT_OG_IMAGE_PATH;
  return {
    ...buildPageShareMetadata({
      title: article.title,
      description: article.excerpt,
      path: articlePath(article),
      imageUrl: cover,
      type: "article",
      publishedTime: article.publishedAt,
      authors: article.author ? [article.author] : undefined,
      tags: article.tags,
    }),
    alternates: { canonical: sourceCanonical ?? articlePath(article) },
    ...(staleGarde || (article.slug.startsWith("rss-") && !sourceCanonical)
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const article = await resolveArticle(slug);
  if (!article) notFound();
  const canonicalSlug = publicArticleSlug(article);
  if (canonicalSlug !== slug) permanentRedirect(`/actualites/${canonicalSlug}`);

  const all = await getArticles();
  const related = all
    .filter((a) => a.slug !== article.slug && a.category === article.category)
    .slice(0, 3);

  const shareUrl = absoluteUrl(articlePath(article));
  const coverForLd = resolveCoverImage({
    image: article.image,
    category: article.category,
    slug: article.slug,
  });

  return (
    <article>
      {/* Hero article */}
      <section className="relative overflow-hidden bg-gradient-to-b from-lagon-100 via-ocean-50 to-white">
        <div
          aria-hidden
          className="absolute inset-0 bg-tapa opacity-40 pointer-events-none"
        />
        <Container className="relative py-12 sm:py-16">
          <Link
            href="/actualites"
            className="inline-flex items-center gap-2 text-sm text-ocean-600 hover:text-tiare-600 mb-6"
          >
            <ArrowLeft size={16} />
            Retour aux actualités
          </Link>

          <div className="flex items-center gap-3 mb-4">
            <Badge variant="lagon">{article.category}</Badge>
            {article.featured && <Badge variant="tiare">À la une</Badge>}
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl text-balance leading-[1.1] text-ocean-950">
            {article.title}
          </h1>

          <p className="mt-5 text-xl text-ocean-700 max-w-3xl text-pretty">
            {article.excerpt}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ocean-600">
            <span className="flex items-center gap-2">
              <Calendar size={14} />
              {formatDateFR(article.publishedAt)}
            </span>
            {article.author && (
              <span className="flex items-center gap-2">
                <User size={14} />
                {article.author}
              </span>
            )}
            {publicArticleTags(article.tags).length > 0 && (
              <span className="flex items-center gap-2">
                <Tag size={14} />
                {publicArticleTags(article.tags).join(", ")}
              </span>
            )}
          </div>

          <div className="mt-8 max-w-xl">
            <ShareButtons
              url={shareUrl}
              title={article.title}
              description={article.excerpt}
              variant="article"
              utmContent={article.slug}
            />
          </div>
        </Container>
      </section>

      <Container>
        <ContentCoverImage
          src={article.image}
          alt={article.title}
          category={article.category}
          slug={article.slug}
          className="-mt-4 sm:-mt-8 rounded-3xl shadow-[var(--shadow-tropical)]"
          sizes="(max-width: 1200px) 100vw, 1200px"
          priority
          overlay={false}
          fit="contain"
        />
      </Container>

      {/* Corps de l'article */}
      <Container size="narrow" className="py-12 sm:py-16">
        <div className="prose-tropical">
          <ArticleBodyText body={article.body} />
        </div>

        {/* Partage */}
        <div className="mt-12 pt-8 border-t border-ocean-100">
          <ShareButtons
            url={shareUrl}
            title={article.title}
            description={article.excerpt}
            variant="article"
            utmContent={article.slug}
          />
        </div>

        <AdSlot slotId="article-bottom" className="mt-10" />
      </Container>

      {/* Articles liés */}
      {related.length > 0 && (
        <section className="py-16 bg-gradient-to-b from-ocean-50 to-white">
          <Container>
            <h2 className="font-display text-2xl sm:text-3xl text-ocean-950 mb-8">
              À lire aussi
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((a) => (
                <Link
                  key={a.slug}
                  href={articlePath(a)}
                  className="group bg-white rounded-2xl border border-ocean-100 overflow-hidden hover:border-tiare-300 hover:shadow-[var(--shadow-tropical)] hover:-translate-y-1 transition-all"
                >
                  <ContentCoverImage
                    src={a.image}
                    alt={a.title}
                    category={a.category}
                    slug={a.slug}
                    className="aspect-[4/5] sm:aspect-[3/4] bg-ocean-50"
                  />
                  <div className="p-5">
                    <Badge variant="lagon">{a.category}</Badge>
                    <h3 className="mt-2 font-display text-lg text-ocean-900 group-hover:text-tiare-600 transition-colors">
                      {a.title}
                    </h3>
                    <p className="mt-1 text-sm text-ocean-600 line-clamp-2">
                      {a.excerpt}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* JSON-LD Article */}
      <JsonLd
        data={newsArticleJsonLd({
          title: article.title,
          excerpt: article.excerpt,
          body: article.body,
          slug: article.slug,
          publishedAt: article.publishedAt,
          updatedAt: article.updatedAt,
          author: article.author,
          tags: article.tags,
          imageUrl: coverForLd,
        })}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Accueil", path: "/" },
          { name: "Actualités", path: "/actualites" },
          { name: article.title, path: articlePath(article) },
        ])}
      />
    </article>
  );
}
