import { SLOTS, HOUSE_ADS, sponsorFor, trackedHref } from "../lib/sponsors";

// One sponsor position. Renders the booked creative, a small "Advertise here"
// card while the slot is unsold, or nothing. Server-rendered and static: no
// script, no rotation, so the page never shifts after it loads.
//
// `as` lets the blog index render the slot as a list card (<article>).
export default function SponsorSlot({ id, page, as: Tag = "aside", className = "" }) {
  const slot = SLOTS[id];
  if (!slot) return null;
  const s = sponsorFor(id, page);

  if (!s) {
    if (!HOUSE_ADS) return null;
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

  const href = trackedHref(s.href, id, page);
  const loading = slot.eager ? "eager" : "lazy";

  if (slot.kind === "native") {
    return (
      <Tag className={`sponsor sponsor-native ${className}`.trim()} data-slot={id}>
        <a className="sponsor-native-card" href={href} target="_blank" rel="sponsored noopener">
          <img className="sponsor-native-img" src={s.image} alt={s.alt || s.advertiser || ""}
            width={s.width || 640} height={s.height || 360} loading={loading} decoding="async" />
          <span className="sponsor-native-body">
            <b>{s.headline}</b>
            {s.text && <span>{s.text}</span>}
            {s.cta && <span className="sponsor-native-cta">{s.cta}</span>}
          </span>
        </a>
        <span className="sponsor-label">Sponsored{s.advertiser ? ` · ${s.advertiser}` : ""}</span>
      </Tag>
    );
  }

  const [mw, mh] = slot.mobile;
  const [dw, dh] = slot.desktop;
  return (
    <Tag className={`sponsor sponsor-banner ${className}`.trim()} data-slot={id}
      style={{
        "--mw": `${mw}px`, "--mr": `${mw} / ${mh}`,
        // Without a desktop creative the phone size is kept on wide screens.
        ...(s.imageDesktop ? { "--dw": `${dw}px`, "--dr": `${dw} / ${dh}` } : {}),
      }}>
      <a className="sponsor-frame" href={href} target="_blank" rel="sponsored noopener">
        <picture>
          {s.imageDesktop && <source media="(min-width: 768px)" srcSet={s.imageDesktop} width={dw} height={dh} />}
          <img src={s.image} alt={s.alt || s.advertiser || "Sponsor"} width={mw} height={mh}
            loading={loading} fetchPriority={slot.eager ? "high" : undefined} decoding="async" />
        </picture>
      </a>
      <span className="sponsor-label">Sponsored</span>
    </Tag>
  );
}
