import RefInput from "../../RefInput";
import CheckBillLoader from "../../CheckBillLoader";
import { notFound } from "next/navigation";
import { DISCOS, refRule } from "../../../lib/discos";
import { COMPANIES, slugFor, codeFromSlug } from "../../../lib/companies";
import { complaintsFor, contentFor, faqsFor, seoFor, SECTIONS, updatedFor } from "../../../lib/discoContent";
import { guidesFor } from "../../../lib/articles";
import { getAllPosts } from "../../../lib/posts";
import { postsForDisco } from "../../../lib/related";
import { tariffFor } from "../../../lib/tariffs";
import { safe, stripVerify } from "../../../lib/verify";
import { SITE_URL, HOME_URL, buildMeta } from "../../../lib/seo";
import ComplaintChannels from "../../ComplaintChannels";
import ContentSection from "../../ContentSection";
import TariffTable from "../../TariffTable";
import Districts from "../../Districts";
import ThisMonthBox from "../../ThisMonthBox";
import SponsorSlot from "../../SponsorSlot";
import { adjustmentPerUnit } from "../../../lib/adjustments";
import { getAdjustmentOverrides } from "../../../lib/adjustmentOverrides";

export const dynamicParams = false;
// Rebuilt hourly so this month's adjustments (which the admin can enter on the
// Settings tab) and new guides appear without a deploy.
export const revalidate = 3600;
// The KV client fetches with no-store, which would otherwise make this page
// render on every request instead of once an hour.
export const dynamic = "force-static";

export function generateStaticParams() {
  return Object.keys(DISCOS).map((code) => ({ slug: slugFor(code) }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const code = codeFromSlug(slug);
  if (!code) return {};
  const [abbr] = DISCOS[code];
  const seo = seoFor(code, new Date().getFullYear());
  if (!seo) return {};
  return buildMeta({
    title: seo.title,
    description: seo.description,
    path: `/${slugFor(code)}`,
    imageAlt: `Check your ${abbr} electricity bill online - eBill Pakistan`,
  });
}

const Search = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3-3" /></svg>
);

export default async function CompanyPage({ params }) {
  const { slug } = await params;
  const code = codeFromSlug(slug);
  if (!code) notFound();

  const [abbr, city, color] = DISCOS[code];
  const ref = refRule(code);
  const c = COMPANIES[code];
  const content = contentFor(code);
  const faqs = faqsFor(code);
  const complaints = complaintsFor(code);
  const tariff = tariffFor(code);
  const year = new Date().getFullYear();
  const others = Object.keys(DISCOS).filter((x) => x !== code);
  const curated = guidesFor(code);
  const mentioned = postsForDisco(code, await getAllPosts()).filter((p) => !curated.some((g) => g.slug === p.slug));
  const guides = [...curated, ...mentioned].slice(0, 8);
  const adj = adjustmentPerUnit(undefined, await getAdjustmentOverrides());
  const contactNumber = safe(complaints?.whatsapp) || safe(complaints?.uan) || null;

  // FAQPage schema is built from this company's REAL questions. stripVerify is a
  // belt-and-braces guard: structured data has no container to omit, so a marker
  // must never survive into it.
  const faqLd = faqs.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map(([q, a]) => ({
          "@type": "Question",
          name: stripVerify(q),
          acceptedAnswer: { "@type": "Answer", text: stripVerify(a) },
        })),
      }
    : null;
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: `${abbr} Bill Check`, item: `${SITE_URL}/${slugFor(code)}` },
    ],
  };

  return (
    <>
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />

      <section className="hero">
        <div className="container">
          <nav aria-label="Breadcrumb" className="hero-crumb">
            <ol>
              <li><a href={HOME_URL}>Home</a></li>
              <li aria-current="page">{abbr} Bill Check</li>
            </ol>
          </nav>
          <span className="eyebrow"><span className="dot" /> {abbr} • {city} region</span>
          <h1>
            {abbr} Bill Check Online <span className="grad">{year}</span>
          </h1>
          <p className="sub">{content?.intro || `${c.full}. Check your ${abbr} bill by reference number.`}</p>

          <form id="lookup" className="search-card" action="/result" method="get">
            <input type="hidden" name="disco" value={code} />
            <div className="search-grid solo">
              <div className="field">
                <label htmlFor="reference">{abbr} reference number</label>
                <div className="control">
                  <RefInput id="reference" name="reference" inputMode="numeric" pattern={ref.pattern}
                    placeholder={`e.g. ${ref.example}`} required autoFocus />
                </div>
              </div>
              <button type="submit" className="btn btn-primary"><Search /> {code === "ajk" ? "Open AJK bill" : `Check ${abbr} Bill`}</button>
            </div>
            <p className="search-foot">
              <span className="only-wide">Your {ref.digits}-digit reference number is printed at the top-left of your {abbr} bill.</span>
              <span className="only-narrow">Reference number: top-left of your {abbr} bill.</span>
            </p>
            <CheckBillLoader />
          </form>
          <SponsorSlot id="C1" page={code} />
        </div>
      </section>

      <section className="section">
        <div className="container article">
          {/* Task 2: the "how to check" steps and the generic "understanding your
              bill" paragraph used to be restated in full on all twelve pages.
              They are now one sentence each, pointing at the single canonical
              explanation. One good guide linked twelve times beats twelve copies. */}
          <p className="page-updated">Last updated: {updatedFor(code)}</p>
          <p className="page-note">eBill Pakistan is an independent service. It is not affiliated with {abbr}, PITC or any government body.</p>
          {code === "ajk" ? (
            <p className="page-lede">
              AJK bills are published on PITC&apos;s AJK bill page, which needs the 18-digit reference number and a
              CAPTCHA code typed by a person, so this site cannot show the bill itself. Enter the reference number
              above and we copy it and open that page for you. New to reading a bill? Our{" "}
              <a href="/sample-bill-explained">annotated sample bill</a> explains every line.
            </p>
          ) : (
            <p className="page-lede">
              Enter the reference number above and your latest {abbr} bill loads in a few seconds —
              free, with no account. New to reading one? Our{" "}
              <a href="/sample-bill-explained">annotated sample bill</a> explains every line.
            </p>
          )}

          <div className="glance" aria-label={`${abbr} at a glance`}>
            {contactNumber && (
              <div className="glance-item">
                <span className="glance-k">{abbr} complaints</span>
                <span className="glance-v"><a href={`tel:${contactNumber.replace(/[^\d+]/g, "")}`}>{contactNumber}</a></span>
                <span className="glance-n">{complaints.whatsapp ? "Complaint cell" : "Toll-free UAN"}; or 118 nationwide</span>
              </div>
            )}
            {!contactNumber && (
              <div className="glance-item">
                <span className="glance-k">Complaints</span>
                <span className="glance-v"><a href="tel:118">118</a></span>
                <span className="glance-n">National helpline, every DISCO</span>
              </div>
            )}
            <div className="glance-item">
              <span className="glance-k">Reference number</span>
              <span className="glance-v">{ref.digits} digits</span>
              <span className="glance-n">Top-left of the bill. <a href="/blog/how-to-find-reference-number-on-electricity-bill">Where to find it</a></span>
            </div>
            <div className="glance-item">
              <span className="glance-k">Rates</span>
              <span className="glance-v"><a href="/electricity-tariff">NEPRA tariff</a></span>
              <span className="glance-n">Same slabs for every DISCO{code === "ajk" ? " except AJK" : ""}</span>
            </div>
            <div className="glance-item">
              <span className="glance-k">Official site</span>
              <span className="glance-v"><a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\/(www\.)?/, "")}</a></span>
              <span className="glance-n">Duplicate bills, notices, schedules</span>
            </div>
          </div>

          {code !== "ajk" && <ThisMonthBox adj={adj} abbr={abbr} />}
          <SponsorSlot id="C2" page={code} />

          <Districts abbr={abbr} cities={c.cities} region={c.region} color={color} />

          {SECTIONS.map(({ key, heading }) => (
            <ContentSection key={key} id={key} heading={heading(abbr)} section={content?.[key]}>
              {/* safe() not a raw render: the image slot is a {{VERIFY}} until a
                  real annotated photo exists, and must vanish in production. */}
              {key === "billLayout" && safe(content?.billLayout?.image) && (
                <p className="bill-image-slot">{safe(content.billLayout.image)}</p>
              )}
            </ContentSection>
          ))}

          <h2>{abbr} tariff bands</h2>
          <p>
            {abbr} does not set your rate — tariffs are notified by NEPRA and applied by every
            distribution company alike. What {abbr} does is read your meter and bill you in the
            bands below.
          </p>
          <TariffTable data={tariff} heading={`${abbr} domestic tariff bands`} compact />

          <ComplaintChannels abbr={abbr} city={city} website={c.website} data={complaints} />

          <h2>Work out your {abbr} bill before it arrives</h2>
          <p>
            The same NEPRA rates apply on every {abbr} connection, so a few numbers are enough to estimate a bill or
            check whether a slab crossing explains a jump.
          </p>
          <div className="tool-links">
            <a className="tool-link" href="/bill-calculator"><b>Bill calculator</b><span>Units in, estimated bill out, with this month&apos;s adjustments.</span></a>
            <a className="tool-link" href="/protected-consumer-checker"><b>Protected consumer checker</b><span>Six months of units tell you whether you qualify, and when.</span></a>
            <a className="tool-link" href="/this-month"><b>This month&apos;s adjustments</b><span>The fuel and quarterly charges in force, and past months.</span></a>
            <a className="tool-link" href="/load-shedding"><b>Is the power on?</b><span>Your feeder&apos;s live status and {abbr}&apos;s schedule page.</span></a>
            <a className="tool-link" href="/complaint-letter"><b>Complaint letter</b><span>A ready letter to your {abbr} SDO for a wrong bill, in English or Urdu.</span></a>
            <a className="tool-link" href="/appliance-calculator"><b>Appliance calculator</b><span>Which appliance is running up the bill.</span></a>
          </div>

          {faqs.length > 0 && (
            <>
              <h2>{abbr} bill: frequently asked questions</h2>
              <div className="faq" style={{ marginTop: 16 }}>
                {faqs.map(([q, a], i) => (
                  <details key={i} open={i === 0}>
                    <summary>{q}</summary>
                    <div className="a">{a}</div>
                  </details>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {guides.length > 0 && (
        <section className="section">
          <div className="container article">
            <h2>Helpful {abbr} guides</h2>
            <ul className="guide-links">
              {guides.map((g) => (
                <li key={g.slug}>
                  <a href={`/blog/${g.slug}`}>{g.title}</a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section" style={{ background: "#fff", borderTop: "1px solid var(--line)" }}>
        <div className="container">
          <div className="section-head"><h2>Check another company&apos;s bill</h2></div>
          <div className="disco-grid">
            {others.map((x) => {
              const [a2, ci2, co2] = DISCOS[x];
              return (
                <a key={x} className="disco-card" href={`/${slugFor(x)}`} style={{ "--c": co2 }}>
                  <span className="badge">{a2.slice(0, 2)}</span>
                  <span className="name">{a2}</span>
                  <span className="city">{ci2}</span>
                </a>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
