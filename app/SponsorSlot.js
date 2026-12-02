import { SLOTS, liveBookings, imageUrl, priorityOf } from "../lib/sponsors";
import { getSponsorData } from "../lib/sponsorStore";

// One sponsor position. A slot can hold several advertisers: all their
// creatives are in the HTML (only the first visible) and a tiny inline script
// picks one per page view, weighted by priority, before the page is painted.
// Every creative in a slot has the same reserved size, so nothing moves.
// Once the chosen one is at least half on screen it is counted as a view.
//
// Unsold: a small "Advertise here" card, or nothing (admin setting).
// `as` lets the blog index render the slot as a list card (<article>).

// Kept short and dependency-free: it runs inline, ahead of the page's scripts.
const ROTATE = `(function(s){var a=[].slice.call(s.querySelectorAll("[data-b]")),i=0,w=function(e){return +e.getAttribute("data-w")||1};if(a.length>1){var t=0,r;a.forEach(function(e){t+=w(e)});r=Math.random()*t;for(i=0;i<a.length-1;i++){r-=w(a[i]);if(r<0)break}a.forEach(function(e,j){e.hidden=j!==i})}var b=a[i];if(!b)return;var sent=0,send=function(){if(sent)return;sent=1;try{navigator.sendBeacon("/api/sponsor-view",b.getAttribute("data-b")+" "+location.pathname)}catch(e){}};if("IntersectionObserver"in window){var o=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){send();o.disconnect()}})},{threshold:.5});o.observe(b)}else send()})(document.currentScript.parentNode)`;

const clickHref = (b, page) => `/api/sponsor-click/${b.id}${page ? `?p=${encodeURIComponent(page)}` : ""}`;

export default async function SponsorSlot({ id, page, as: Tag = "aside", className = "" }) {
  const slot = SLOTS[id];
  if (!slot) return null;
  const data = await getSponsorData();
  const live = liveBookings(data, id, page);

  if (!live.length) {
    if (!data.settings.house) return null;
    return (
      <Tag className={`sponsor sponsor-house ${className}`.trim()} data-slot={id}>
        <a className="sponsor-house-card" href="/contact">
          <b>Advertise on eBill Pakistan</b>
          <span>Put your offer in front of people checking their bills every month.</span>
          <span className="sponsor-house-go">Ask about this space</span>
        </a>
      </Tag>
    );
  }

  // With one advertiser the slot can load eagerly where the slot allows it;
  // with several, only the chosen creative should download, so all are lazy
  // (an image already on screen still loads straight away).
  const loading = slot.eager && live.length === 1 ? "eager" : "lazy";
  const script = <script dangerouslySetInnerHTML={{ __html: ROTATE }} />;

  if (slot.kind === "native") {
    return (
      <Tag className={`sponsor sponsor-native ${className}`.trim()} data-slot={id}>
        {live.map((s, i) => (
          <div key={s.id} className="sponsor-cand" data-b={s.id} data-w={priorityOf(s)} hidden={i > 0} suppressHydrationWarning>
            <a className="sponsor-native-card" href={clickHref(s, page)} target="_blank" rel="sponsored noopener">
              <img className="sponsor-native-img" src={imageUrl(s.image)} alt={s.alt || s.advertiser || ""}
                width={640} height={360} loading={loading} decoding="async" />
              <span className="sponsor-native-body">
                <b>{s.headline}</b>
                {s.text && <span>{s.text}</span>}
                {s.cta && <span className="sponsor-native-cta">{s.cta}</span>}
              </span>
            </a>
            <span className="sponsor-label">Sponsored{s.advertiser ? ` · ${s.advertiser}` : ""}</span>
          </div>
        ))}
        {script}
      </Tag>
    );
  }

  const [mw, mh] = slot.mobile;
  const [dw, dh] = slot.desktop;
  return (
    <Tag className={`sponsor sponsor-banner ${className}`.trim()} data-slot={id}>
      {live.map((s, i) => {
        const desktop = imageUrl(s.imageDesktop);
        return (
          <a key={s.id} className="sponsor-frame" href={clickHref(s, page)} target="_blank" rel="sponsored noopener"
            data-b={s.id} data-w={priorityOf(s)} hidden={i > 0} suppressHydrationWarning
            style={{
              "--mw": `${mw}px`, "--mr": `${mw} / ${mh}`,
              // Without a desktop creative the phone size is kept on wide screens.
              ...(desktop ? { "--dw": `${dw}px`, "--dr": `${dw} / ${dh}` } : {}),
            }}>
            <picture>
              {desktop && <source media="(min-width: 768px)" srcSet={desktop} width={dw} height={dh} />}
              <img src={imageUrl(s.image)} alt={s.alt || s.advertiser || "Sponsor"} width={mw} height={mh}
                loading={loading} fetchPriority={loading === "eager" ? "high" : undefined} decoding="async" />
            </picture>
          </a>
        );
      })}
      <span className="sponsor-label">Sponsored</span>
      {script}
    </Tag>
  );
}
