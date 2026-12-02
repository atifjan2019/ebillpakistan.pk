import { notFound } from "next/navigation";
import { getAllPosts, getPost } from "../../../../lib/posts";
import { translationFor } from "../../../../lib/articles";
import { authorFor } from "../../../../lib/authors";
import { SITE_URL, OG_IMAGE, buildMeta } from "../../../../lib/seo";
import { TARIFF_BY_KEY } from "../../../../lib/tariffs";
import TariffTable from "../../../TariffTable";
import BillImage from "../../../BillImage";
import { Byline } from "../../../Byline";
import { companyLinksFor, toolLinksFor } from "../../../../lib/related";
import SponsorSlot from "../../../SponsorSlot";

// dynamicParams + force-static: slugs published via /api/posts after the build
// are rendered on first request and cached (the API revalidates their path).
export const dynamicParams = true;
export const dynamic = "force-static";
// Sponsor bookings (admin Sponsors tab) start and end by date, so the page is
// rebuilt hourly as well as straight after a change in the admin.
export const revalidate = 3600;

// Render an article's HTML, swapping inline sentinels for React components (a real
// node can't live inside an HTML string):
//   <!-- tariff:KEY -->     -> <TariffTable> for that dataset
//   <!-- billimage:CODE --> -> <BillImage> for that company (or nothing)
//   <!-- slot:ID -->        -> <SponsorSlot> (added by withSponsorSlot, not by authors)
// Legacy `<!-- sponsored -->` sentinels left in older posts are matched and
// dropped so they render nothing.
function renderBody(html) {
  // Tables scroll sideways on a phone instead of breaking the layout.
  const src = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");

  const parts = [];
  const re = /<!--\s*(?:tariff:(\w+)|billimage:(\w+)|slot:(B1)|sponsored(?::\S+)?)\s*-->/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(src))) {
    const before = src.slice(last, m.index);
    if (before.trim()) parts.push(<div key={`h${i}`} dangerouslySetInnerHTML={{ __html: before }} />);
    if (m[1]) {
      const data = TARIFF_BY_KEY[m[1]];
      if (data) parts.push(<TariffTable key={`t${i}`} data={data} compact />);
    }
    if (m[2]) parts.push(<BillImage key={`b${i}`} code={m[2]} />);
    if (m[3]) parts.push(<SponsorSlot key={`s${i}`} id={m[3]} />);
    last = m.index + m[0].length;
    i++;
  }
  const rest = src.slice(last);
  if (rest.trim()) parts.push(<div key={`h${i}`} dangerouslySetInnerHTML={{ __html: rest }} />);
  return parts;
}

// B1 sits after the intro and the first section: just before the second <h2>.
// A short post with fewer headings gets it after its third paragraph instead,
// and one shorter than that gets no B1 at all.
function withSponsorSlot(html) {
  const src = String(html || "");
  const h2 = [...src.matchAll(/<h2[\s>]/g)];
  if (h2.length >= 2) return src.slice(0, h2[1].index) + "<!-- slot:B1 -->" + src.slice(h2[1].index);
  const p = [...src.matchAll(/<\/p>/g)];
  if (p.length >= 4) {
    const at = p[2].index + 4;
    return src.slice(0, at) + "<!-- slot:B1 -->" + src.slice(at);
  }
  return src;
}

// Reading time comes from the rendered HTML with the tags stripped.
const wordCount = (html) => String(html || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

export async function generateStaticParams() {
  return (await getAllPosts()).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const a = await getPost(slug);
  if (!a) return {};
  // twitter:image:alt + og:image:alt use the article title (FIX 5).
  const meta = buildMeta({
    title: a.metaTitle,
    description: a.metaDescription,
    path: `/blog/${a.slug}`,
    type: "article",
    imageAlt: a.title,
  });
  meta.openGraph.publishedTime = a.publishedDate;
  const twin = translationFor(a.slug);
  if (twin) {
    const en = a.lang === "ur" ? twin : a;
    const ur = a.lang === "ur" ? a : twin;
    meta.alternates.languages = { en: `/blog/${en.slug}`, ur: `/blog/${ur.slug}`, "x-default": `/blog/${en.slug}` };
    meta.openGraph.locale = a.lang === "ur" ? "ur_PK" : "en_PK";
  }
  return meta;
}

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const a = await getPost(slug);
  if (!a) notFound();

  const author = authorFor(a);
  const pageUrl = `${SITE_URL}/blog/${a.slug}`;
  const companies = companyLinksFor(a);
  const tools = toolLinksFor(a);
  const twin = translationFor(a.slug);
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.metaDescription,
    datePublished: a.publishedDate,
    dateModified: a.lastUpdated || a.publishedDate,
    image: a.coverImage || `${SITE_URL}${OG_IMAGE.url}`,
    mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
    // A named Person (not the Organization) so the byline, the author page and
    // the structured data all agree on who is accountable for this article.
    author: {
      "@type": "Person",
      "@id": `${SITE_URL}/author/${author.slug}#person`,
      name: author.name,
      url: `${SITE_URL}/author/${author.slug}`,
      jobTitle: author.role,
    },
    publisher: {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "eBill Pakistan",
      url: `${SITE_URL}/`,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/images/logo.png` },
    },
  };
  const faqLd = a.faqs?.length ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: a.faqs.map(([q, ans]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: ans },
    })),
  } : null;
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
      { "@type": "ListItem", position: 3, name: a.title, item: pageUrl },
    ],
  };

  return (
    <section className="legal-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />

      <div className="container legal-inner post-inner">
        <nav aria-label="Breadcrumb" className="crumb">
          <a href="/">Home</a> <span>/</span> <a href="/blog">Blog</a> <span>/</span> <span aria-current="page">{a.title}</span>
        </nav>
        {twin && (
          <p className="lang-switch" lang={twin.lang || "en"} dir={twin.dir || "ltr"}>
            <a href={`/blog/${twin.slug}`}>{a.lang === "ur" ? "Read this guide in English" : "یہ گائیڈ اردو میں پڑھیں"}</a>
          </p>
        )}
        <h1 lang={a.lang} dir={a.dir}>{a.h1}</h1>
        <Byline author={author} publishedDate={a.publishedDate} lastUpdated={a.lastUpdated} words={wordCount(a.content)} />

        <article className="prose" lang={a.lang} dir={a.dir}>{renderBody(withSponsorSlot(a.content))}</article>

        {a.faqs?.length > 0 && (
          <div className="faq" style={{ marginTop: 32 }}>
            <h2>Frequently asked questions</h2>
            {a.faqs.map(([q, ans], i) => (
              <details key={i} open={i === 0}>
                <summary>{q}</summary>
                <div className="a">{ans}</div>
              </details>
            ))}
          </div>
        )}

        <SponsorSlot id="B2" />
        {(companies.length > 0 || tools.length > 0) && (
          <div className="post-related">
            {companies.length > 0 && (
              <div>
                <h2>Company pages mentioned</h2>
                <div className="post-related-row">
                  {companies.map((c) => (
                    <a key={c.code} className="post-related-chip" href={c.href}><b>{c.abbr}</b> bill check, {c.city}</a>
                  ))}
                </div>
              </div>
            )}
            {tools.length > 0 && (
              <div>
                <h2>Work it out for your own bill</h2>
                <div className="tool-links">
                  {tools.map(([href, title, text]) => (
                    <a key={href} className="tool-link" href={href}><b>{title}</b><span>{text}</span></a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="blog-cta">
          <p>Ready to check your electricity bill? It takes about ten seconds, free and with no sign-up.</p>
          <a className="btn btn-primary" href="/">Check your bill now</a>
        </div>

        <footer className="post-foot">
          <div className="post-foot-author">
            <p>
              Written by <a href={`/author/${author.slug}`} rel="author">{author.name}</a>,{" "}
              {author.role}.
            </p>
            <p>
              Figures on this page are sourced and reviewed under our{" "}
              <a href="/editorial-policy">editorial policy</a>. Spotted a mistake?{" "}
              <a href="/contact">Tell us</a>{" "}and we&apos;ll fix it.
            </p>
          </div>
          <p className="legal-note"><a href="/blog">← Back to all guides</a></p>
        </footer>
      </div>
    </section>
  );
}
