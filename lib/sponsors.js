// Direct-sold sponsor slots. Seven fixed positions, at most two per page:
//
//   H1  home, below the checker trust row        320x100 / 728x90   (loads eager)
//   H2  home, after "Find your company"          300x250 / 728x90
//   C1  company pages, under the Check form      320x100 / 728x90   (loads eager)
//   C2  company pages, after "This month"        300x250 / 336x280
//   B1  blog posts, after the first section      300x250 / 336x280
//   B2  blog posts, end of article               native card
//   B3  blog index, 3rd card in the list         native card
//
// To book a slot, add an entry to SPONSORS below, put the creatives in
// public/sponsors/ (JPG or WebP, under 80 KB, static or one slow loop) and
// rebuild. Banner slots take `image` (phone size) and `imageDesktop`; native
// cards take `image` (16:9 or square), `headline`, `text` and `cta`.
// `only` limits a C slot to some companies, by code, e.g. ["lesco", "iesco"].
//
// Example:
//   C1: {
//     advertiser: "Acme Solar",
//     href: "https://acme.example/offer",
//     image: "/sponsors/acme-320x100.webp",
//     imageDesktop: "/sponsors/acme-728x90.webp",
//     alt: "Acme Solar: 10% off rooftop panels",
//   },

export const SLOTS = {
  H1: { kind: "banner", mobile: [320, 100], desktop: [728, 90], eager: true },
  H2: { kind: "banner", mobile: [300, 250], desktop: [728, 90] },
  C1: { kind: "banner", mobile: [320, 100], desktop: [728, 90], eager: true },
  C2: { kind: "banner", mobile: [300, 250], desktop: [336, 280] },
  B1: { kind: "banner", mobile: [300, 250], desktop: [336, 280] },
  B2: { kind: "native" },
  B3: { kind: "native" },
};

export const SPONSORS = {};

// While a slot is unsold it shows a small "Advertise here" card that links to
// the contact page. Set to false to leave unsold slots empty instead.
export const HOUSE_ADS = true;

const UTM_SOURCE = "ebillpakistan";

// The booked sponsor for a slot on this page, or null. `page` is the company
// code on company pages, so `only` can target some companies.
export function sponsorFor(slot, page) {
  const s = SPONSORS[slot];
  if (!s || !s.href || !s.image) return null;
  if (Array.isArray(s.only) && s.only.length && !s.only.includes(page)) return null;
  return s;
}

// Adds UTM tags so the advertiser can count clicks from each slot in their own
// analytics. Tags already on the link are kept.
export function trackedHref(href, slot, page) {
  try {
    const u = new URL(href);
    const set = (k, v) => { if (!u.searchParams.has(k)) u.searchParams.set(k, v); };
    set("utm_source", UTM_SOURCE);
    set("utm_medium", SLOTS[slot]?.kind === "native" ? "native" : "banner");
    set("utm_campaign", slot.toLowerCase());
    if (page) set("utm_content", page);
    return u.toString();
  } catch {
    return href;
  }
}
