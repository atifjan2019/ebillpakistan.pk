// Sponsor bookings, creatives and counts, managed from the Sponsors tab of
// /admin. Server-only.
//
// A slot can hold several bookings at once. Each page view shows one of the
// slot's live bookings, picked at random in proportion to its priority.
//
// Redis keys:
//   sponsors:bookings     hash, booking id -> booking JSON (includes its slot)
//   sponsors:settings     { house: bool }
//   sponsors:img:<id>     one creative, { type, data } with data in base64.
//                         <id> is a hash of the bytes, so a URL never changes
//                         meaning and can be cached for a year.
//   sponsors:clicks       hash, "<bookingId>:<YYYY-MM>" and "<bookingId>:all"
//   sponsors:views        hash, same fields, for times a banner was on screen
//   sponsors:pageclicks   hash, "<YYYY-MM>:<path>" and "all:<path>", so the
//   sponsors:pageviews    admin can rank the pages that deliver views and clicks
//
// Without REDIS_URL (local development) everything lives in one temp file.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cache } from "react";
import { redis } from "./redis";
import { SLOTS, MAX_IMAGE_BYTES, todayPK } from "./sponsors";
import { DISCOS } from "./discos";
import { slugFor } from "./companies";

const COMPANY_PATHS = Object.fromEntries(Object.keys(DISCOS).map((c) => [c, `/${slugFor(c)}`]));

const BOOKINGS_KEY = "sponsors:bookings";
const SETTINGS_KEY = "sponsors:settings";
const COUNT_KEYS = { click: "sponsors:clicks", view: "sponsors:views" };
const PAGE_KEYS = { click: "sponsors:pageclicks", view: "sponsors:pageviews" };
const IMG_PREFIX = "sponsors:img:";
const DEV_FILE = path.join(os.tmpdir(), "ebillpakistan-sponsors.json");

const devRead = () => {
  try {
    const d = JSON.parse(fs.readFileSync(DEV_FILE, "utf8"));
    return { bookings: {}, settings: {}, images: {}, click: {}, view: {}, pageclick: {}, pageview: {}, ...d };
  } catch {
    return { bookings: {}, settings: {}, images: {}, click: {}, view: {}, pageclick: {}, pageview: {} };
  }
};
const devWrite = (d) => fs.writeFileSync(DEV_FILE, JSON.stringify(d));

export const newBookingId = () => crypto.randomBytes(6).toString("hex");
export const isBookingId = (id) => /^[a-f0-9]{12}$/.test(String(id || ""));

// Every booking plus the settings. With { strict: true } a database error is
// thrown; otherwise it returns no bookings (an empty slot beats an error page).
export async function loadSponsorData({ strict = false } = {}) {
  let bookings = {};
  let settings = {};
  try {
    if (redis) {
      [bookings, settings] = await Promise.all([redis.hgetall(BOOKINGS_KEY), redis.get(SETTINGS_KEY)]);
    } else {
      const d = devRead();
      bookings = d.bookings;
      settings = d.settings;
    }
  } catch (e) {
    if (strict) throw e;
    bookings = {};
    settings = {};
  }
  const list = Object.values(bookings || {}).filter((b) => b && typeof b === "object" && SLOTS[b.slot] && isBookingId(b.id));
  list.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  // "Advertise here" cards are off until switched on in the admin, so a
  // site under AdSense review shows no empty ad space.
  return { bookings: list, settings: { house: settings?.house === true } };
}

// One read per page render, however many slots the page has. When the hourly
// rebuild of a page hits a database error it throws, so Next.js keeps serving
// the last good page instead of caching one without the advertisers. During
// `next build` it does not throw: a build must not fail over sponsor slots.
export const getSponsorData = cache(() =>
  loadSponsorData({ strict: process.env.NEXT_PHASE !== "phase-production-build" }));

export async function saveBooking(booking) {
  if (!SLOTS[booking.slot] || !isBookingId(booking.id)) throw new Error("Bad booking");
  if (redis) await redis.hset(BOOKINGS_KEY, { [booking.id]: booking });
  else { const d = devRead(); d.bookings[booking.id] = booking; devWrite(d); }
}

export async function removeBooking(id) {
  if (redis) await redis.hdel(BOOKINGS_KEY, id);
  else { const d = devRead(); delete d.bookings[id]; devWrite(d); }
}

export async function saveSponsorSettings(settings) {
  if (redis) await redis.set(SETTINGS_KEY, settings);
  else { const d = devRead(); d.settings = settings; devWrite(d); }
}

// ---------- creatives ----------

// The real file type from the first bytes, whatever the upload claims.
function sniffType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.length > 6 && /^GIF8[79]a$/.test(buf.toString("ascii", 0, 6))) return "image/gif";
  return null;
}

// Counts the frames of a GIF by walking its blocks (header, colour tables,
// extensions, image descriptors), so bytes inside the picture data can never
// be mistaken for a frame. A broken file stops the walk early.
function gifFrames(buf) {
  let p = 13;
  if (buf.length < p) return 0;
  if (buf[10] & 0x80) p += 3 * 2 ** ((buf[10] & 7) + 1);
  const skipSubBlocks = () => {
    while (p < buf.length && buf[p] !== 0) p += buf[p] + 1;
    p += 1;
  };
  let frames = 0;
  while (p < buf.length) {
    const b = buf[p];
    if (b === 0x2c) {
      if (++frames > 1) return frames;
      const flags = buf[p + 9];
      p += 10;
      if (flags & 0x80) p += 3 * 2 ** ((flags & 7) + 1);
      p += 1; // LZW minimum code size
      skipSubBlocks();
    } else if (b === 0x21) {
      p += 2;
      skipSubBlocks();
    } else {
      break; // 0x3b is the end of the file; anything else is not a GIF block
    }
  }
  return frames;
}

// Banners must be still images. A GIF with more than one frame, a PNG with an animation chunk (APNG)
// or a WebP with an animation chunk is refused.
function isAnimated(buf, type) {
  if (type === "image/gif") return gifFrames(buf) > 1;
  if (type === "image/png") {
    const idat = buf.indexOf("IDAT");
    const actl = buf.indexOf("acTL");
    return actl !== -1 && (idat === -1 || actl < idat);
  }
  if (type === "image/webp") return buf.indexOf("ANIM") !== -1 && buf.indexOf("ANMF") !== -1;
  return false;
}

// Stores an uploaded File and returns { id, type, bytes }, { none } or { error }.
export async function storeImage(file) {
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) return { none: true };
  if (file.size > MAX_IMAGE_BYTES) return { error: `${file.name || "The image"} is ${Math.round(file.size / 1024)} KB. The limit is ${MAX_IMAGE_BYTES / 1024} KB.` };
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffType(buf);
  if (!type) return { error: `${file.name || "That file"} is not a JPG, WebP, PNG or GIF image.` };
  if (isAnimated(buf, type)) return { error: `${file.name || "That image"} is animated. Banners must be still images: save it as a single-frame JPG, PNG or WebP.` };
  const id = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 24);
  const value = { type, data: buf.toString("base64") };
  if (redis) await redis.set(IMG_PREFIX + id, value);
  else { const d = devRead(); d.images[id] = value; devWrite(d); }
  return { id, type, bytes: buf.length };
}

export async function readImage(id) {
  if (!/^[a-f0-9]{24}$/.test(String(id))) return null;
  const v = redis ? await redis.get(IMG_PREFIX + id) : devRead().images[id];
  if (!v?.data || !v?.type) return null;
  return { type: v.type, body: Buffer.from(v.data, "base64") };
}

// Deletes creatives no booking uses any more.
// Reads strictly: an unreadable booking list must never look like "nothing
// uses these images".
export async function deleteImagesIfUnused(ids) {
  const { bookings } = await loadSponsorData({ strict: true });
  const used = new Set(bookings.flatMap((b) => [b.image?.id, b.imageDesktop?.id]).filter(Boolean));
  const drop = [...new Set(ids)].filter((id) => id && !used.has(id));
  if (!drop.length) return;
  if (redis) await redis.del(...drop.map((id) => IMG_PREFIX + id));
  else { const d = devRead(); for (const id of drop) delete d.images[id]; devWrite(d); }
}

// ---------- counts ----------

// Only real pages that carry slots are ranked: the home page, the blog index,
// the company pages and published posts. Anything else (a made-up path) is
// counted for the booking but not for a page, so the ranking cannot be filled
// with junk.
let postPaths = { at: 0, set: new Set() };
async function isPostPath(p) {
  if (Date.now() - postPaths.at > 5 * 60_000) {
    try {
      const { getAllPosts } = await import("./posts");
      postPaths = { at: Date.now(), set: new Set((await getAllPosts()).map((x) => `/blog/${x.slug}`)) };
    } catch {
      postPaths.at = Date.now();
    }
  }
  return postPaths.set.has(p);
}

export async function slotPagePath(path) {
  const raw = String(path || "").split(/[?#]/)[0];
  if (!raw.startsWith("/") || raw.length > 120) return null;
  const p = raw.replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/blog") return p;
  if (Object.values(COMPANY_PATHS).includes(p)) return p;
  if (p.startsWith("/blog/") && (await isPostPath(p))) return p;
  return null;
}

// kind: "click" | "view". `path` is the page it happened on, when known.
export async function count(kind, bookingId, path) {
  const key = COUNT_KEYS[kind];
  if (!key || !isBookingId(bookingId)) return;
  const month = todayPK().slice(0, 7);
  const fields = [`${bookingId}:${month}`, `${bookingId}:all`];
  const page = await slotPagePath(path);
  const pageFields = page ? [`${month}:${page}`, `all:${page}`] : [];
  if (redis) {
    const p = redis.pipeline();
    for (const f of fields) p.hincrby(key, f, 1);
    for (const f of pageFields) p.hincrby(PAGE_KEYS[kind], f, 1);
    await p.exec();
  } else {
    const d = devRead();
    for (const f of fields) d[kind][f] = (d[kind][f] || 0) + 1;
    for (const f of pageFields) d[`page${kind}`][f] = (d[`page${kind}`][f] || 0) + 1;
    devWrite(d);
  }
}

// The months the rankings can show: this month and last month, as YYYY-MM.
export function rankMonths() {
  const thisM = todayPK().slice(0, 7);
  const [y, m] = thisM.split("-").map(Number);
  return { month: thisM, last: m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}` };
}

// Pages ranked by sponsor views and clicks in a period ("YYYY-MM" or "all"):
// [{ path, views, clicks }], unsorted.
export async function pageCounts(period) {
  const [clicks, views] = redis
    ? await Promise.all([redis.hgetall(PAGE_KEYS.click), redis.hgetall(PAGE_KEYS.view)])
    : [devRead().pageclick, devRead().pageview];
  const rows = {};
  const add = (all, k) => {
    for (const [f, n] of Object.entries(all || {})) {
      const i = f.indexOf(":");
      if (f.slice(0, i) !== period) continue;
      const path = f.slice(i + 1);
      (rows[path] ||= { path, views: 0, clicks: 0 })[k] += Number(n) || 0;
    }
  };
  add(views, "views");
  add(clicks, "clicks");
  return Object.values(rows);
}

// { [bookingId]: { clicks: { thisMonth, lastMonth, all }, views: { ... } } }
export async function bookingCounts(bookingIds) {
  const [clicks, views] = redis
    ? await Promise.all([redis.hgetall(COUNT_KEYS.click), redis.hgetall(COUNT_KEYS.view)])
    : [devRead().click, devRead().view];
  const thisM = todayPK().slice(0, 7);
  const [y, m] = thisM.split("-").map(Number);
  const lastM = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const pick = (all, id) => ({
    thisMonth: Number(all?.[`${id}:${thisM}`] || 0),
    lastMonth: Number(all?.[`${id}:${lastM}`] || 0),
    all: Number(all?.[`${id}:all`] || 0),
  });
  const out = {};
  for (const id of bookingIds) out[id] = { clicks: pick(clicks, id), views: pick(views, id) };
  return out;
}
