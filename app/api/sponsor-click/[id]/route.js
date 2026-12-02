// A click on a sponsor creative: counts it, then sends the visitor on to the
// advertiser's link with UTM tags. The
// destination always comes from the stored booking, never from the request,
// so this cannot be used to redirect anywhere else.
import crypto from "node:crypto";
import { loadSponsorData, count, isBookingId } from "../../../../lib/sponsorStore";
import { bookingStatus, trackedHref } from "../../../../lib/sponsors";
import { redis, slidingWindowLimit } from "../../../../lib/redis";
import { DISCOS } from "../../../../lib/discos";

export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse/i;

// Relative, so it is right whatever host the app sees behind nginx.
const toHome = () => new Response(null, { status: 302, headers: { Location: "/", "Cache-Control": "no-store" } });

export async function GET(req, { params }) {
  const { id } = await params;
  const url = new URL(req.url);
  const pageParam = url.searchParams.get("p") || "";
  const page = Object.hasOwn(DISCOS, pageParam) ? pageParam : undefined;

  if (!isBookingId(id)) return toHome();
  const { bookings } = await loadSponsorData();
  const booking = bookings.find((b) => b.id === id);
  // An ended or paused booking still sends a late click on to the advertiser
  // (the page may be up to an hour old), but only live clicks are counted.
  if (!booking || bookingStatus(booking) === "incomplete") return toHome();

  const ua = req.headers.get("user-agent") || "";
  if (bookingStatus(booking) === "live" && !BOT.test(ua)) {
    try {
      // The same person clicking again within ten minutes is counted once.
      let fresh = true;
      if (redis) {
        const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
        const who = crypto.createHash("sha256").update(`${ip}|${ua}`).digest("hex").slice(0, 16);
        fresh = (await slidingWindowLimit({ prefix: "rl:spc", id: `${id}:${who}`, limit: 1, windowMs: 10 * 60_000 })).success;
      }
      if (fresh) {
        let path = null;
        try {
          const ref = new URL(req.headers.get("referer") || "");
          if (/(^|\.)ebillpakistan\.pk$|^localhost$/.test(ref.hostname)) path = ref.pathname;
        } catch {
          path = null;
        }
        await count("click", id, path);
      }
    } catch {
      // Counting must never stop the visitor reaching the advertiser.
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: trackedHref(booking.href, booking.slot, page),
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "origin",
    },
  });
}
