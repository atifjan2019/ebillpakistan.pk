// Counts a sponsor creative as viewed: sent by the slot script once the chosen
// creative is at least half on screen. The body is the booking id and the page path. Only
// bookings that exist are counted, and one browser counts once a minute per
// booking, so a reload loop cannot run the numbers up.
import crypto from "node:crypto";
import { loadSponsorData, count, isBookingId } from "../../../lib/sponsorStore";
import { redis, slidingWindowLimit } from "../../../lib/redis";

export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;
let known = { at: 0, ids: new Set() };

async function exists(id) {
  if (Date.now() - known.at > 60_000) {
    const { bookings } = await loadSponsorData();
    known = { at: Date.now(), ids: new Set(bookings.map((b) => b.id)) };
  }
  return known.ids.has(id);
}

export async function POST(req) {
  // "<bookingId> <page path>"
  const [id = "", path = ""] = (await req.text()).trim().slice(0, 200).split(/\s+/);
  const ua = req.headers.get("user-agent") || "";
  try {
    if (isBookingId(id) && !BOT.test(ua) && (await exists(id))) {
      let fresh = true;
      if (redis) {
        const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
        const who = crypto.createHash("sha256").update(`${ip}|${ua}`).digest("hex").slice(0, 16);
        const ipKey = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16);
        // Once a minute per booking per browser, and at most 60 views in ten
        // minutes from one address whatever browser it claims to be.
        fresh = (await slidingWindowLimit({ prefix: "rl:spv", id: `${id}:${who}`, limit: 1, windowMs: 60_000 })).success
          && (await slidingWindowLimit({ prefix: "rl:spvip", id: ipKey, limit: 60, windowMs: 10 * 60_000 })).success;
      }
      if (fresh) await count("view", id, path);
    }
  } catch {
    // A lost view count is not worth an error for the visitor.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
