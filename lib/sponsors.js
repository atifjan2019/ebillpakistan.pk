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
// Bookings are managed on the Sponsors tab of /admin and stored in Redis
// (lib/sponsorStore.js). A slot can hold several advertisers: each page view
// shows one, picked at random in proportion to its priority. This file holds
// the fixed slot definitions and the rules shared by the pages, the click
// route and the admin page.

export const SLOTS = {
  H1: { name: "Home page, top banner", kind: "banner", page: "Home", position: "Below the checker trust row", mobile: [320, 100], desktop: [728, 90], eager: true },
  H2: { name: "Home page, middle banner", kind: "banner", page: "Home", position: "After \"Find your company\"", mobile: [300, 250], desktop: [728, 90] },
  C1: { name: "Company pages, top banner", kind: "banner", page: "Company pages", position: "Under the Check button", mobile: [320, 100], desktop: [728, 90], eager: true },
  C2: { name: "Company pages, middle banner", kind: "banner", page: "Company pages", position: "After \"This month on your bill\"", mobile: [300, 250], desktop: [336, 280] },
  B1: { name: "Blog posts, banner inside the article", kind: "banner", page: "Blog posts", position: "After the intro and first section", mobile: [300, 250], desktop: [336, 280] },
  B2: { name: "Blog posts, card at the end", kind: "native", page: "Blog posts", position: "End of article, before related links" },
  B3: { name: "Blog list, card between posts", kind: "native", page: "Blog index", position: "3rd card in the post list" },
};

export const SLOT_IDS = Object.keys(SLOTS);

// Creatives: still JPG, WebP, PNG or GIF images, at most 200 KB each.
export const MAX_IMAGE_BYTES = 200 * 1024;

// Today's date in Pakistan as YYYY-MM-DD. Start and end dates are whole days
// in Pakistan time, both included.
export function todayPK(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// Priority 1 to 10. A booking with priority 4 is shown four times as often as
// one with priority 1 in the same slot. Equal priorities share views equally.
export const MIN_PRIORITY = 1;
export const MAX_PRIORITY = 10;
export const priorityOf = (b) => Math.min(MAX_PRIORITY, Math.max(MIN_PRIORITY, Math.round(Number(b?.priority) || 1)));

// "live" | "scheduled" | "ended" | "off" | "incomplete"
export function bookingStatus(booking, today = todayPK()) {
  if (!booking.href || !booking.image?.id || (SLOTS[booking.slot]?.kind === "native" && !booking.headline)) return "incomplete";
  if (!booking.enabled) return "off";
  if (booking.from && today < booking.from) return "scheduled";
  if (booking.to && today > booking.to) return "ended";
  return "live";
}

// A C-slot booking can be limited to some companies; elsewhere `only` is empty.
const showsOn = (b, page) => !(Array.isArray(b.only) && b.only.length) || b.only.includes(page);

// The live bookings for a slot on this page, in a stable order.
export function liveBookings(data, slot, page, today = todayPK()) {
  return (data?.bookings || []).filter((b) => b.slot === slot && bookingStatus(b, today) === "live" && showsOn(b, page));
}

// The share of views each live booking in a slot gets, as { [id]: 0..1 }.
// For C slots this is the share on a company page every booking shows on.
export function viewShares(bookings) {
  const total = bookings.reduce((n, b) => n + priorityOf(b), 0);
  return Object.fromEntries(bookings.map((b) => [b.id, total ? priorityOf(b) / total : 0]));
}

// The last day of a booking that starts on `from` and runs `weeks` weeks.
export function endAfterWeeks(from, weeks) {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7 - 1);
  return d.toISOString().slice(0, 10);
}

export const imageUrl = (img) => (img?.id ? `/api/sponsor-image/${img.id}` : null);

const UTM_SOURCE = "ebillpakistan";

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
