"use server";
// Server actions for the Sponsors tab. Each one re-checks the admin session:
// a server action is a reachable endpoint in its own right.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAuthed } from "./auth";
import { SLOTS, MIN_PRIORITY, MAX_PRIORITY, todayPK, endAfterWeeks } from "../../../lib/sponsors";
import { DISCOS } from "../../../lib/discos";
import { slugFor } from "../../../lib/companies";
import { getAllPosts } from "../../../lib/posts";
import {
  loadSponsorData, saveBooking, removeBooking, saveSponsorSettings, storeImage, deleteImagesIfUnused, newBookingId,
} from "../../../lib/sponsorStore";

// Back to the Sponsors tab with a message. `view` is extra query text (the
// form to reopen after an error), `hash` an element to scroll to.
const back = (kind, text, { view = "", hash = "" } = {}) =>
  redirect(`/admin?tab=sponsors${view}&${kind}=${encodeURIComponent(text)}${hash ? `#${hash}` : ""}`);

// Rebuild the pages that show these slots, so a change is live within a
// minute instead of at the next hourly refresh.
async function refreshPages(slots) {
  const kinds = new Set(slots.map((s) => s[0]));
  if (kinds.has("H")) revalidatePath("/");
  if (kinds.has("C")) for (const code of Object.keys(DISCOS)) revalidatePath(`/${slugFor(code)}`);
  if (slots.includes("B3")) revalidatePath("/blog");
  if (slots.includes("B1") || slots.includes("B2")) {
    try {
      for (const p of await getAllPosts()) revalidatePath(`/blog/${p.slug}`);
    } catch {
      // Posts refresh on their own within the hour.
    }
  }
}

const text = (formData, k, max) => String(formData.get(k) || "").replace(/\s+/g, " ").trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const anchor = (b) => (b?.id ? `b-${b.id}` : "");

export async function saveSponsor(formData) {
  if (!(await isAuthed())) redirect("/admin");
  const { bookings } = await loadSponsorData();
  const bookingId = String(formData.get("bookingId") || "");
  const existing = bookingId ? bookings.find((b) => b.id === bookingId) : null;
  if (bookingId && !existing) back("err", "That advertiser no longer exists.");
  const slot = existing ? existing.slot : String(formData.get("slot") || "");
  const def = SLOTS[slot];
  if (!def) back("err", "Pick where the banner should show.", { view: "&v=new" });
  // An error reopens the same form.
  const view = existing ? `&v=edit&id=${existing.id}` : `&v=new&slot=${slot}`;
  const fail = (m) => back("err", `Not saved: ${m}`, { view });

  const advertiser = text(formData, "advertiser", 60);
  if (!advertiser) fail("enter the advertiser's name.");

  const href = text(formData, "href", 600);
  let okLink = false;
  try {
    okLink = /^https?:$/.test(new URL(href).protocol);
  } catch {
    okLink = false;
  }
  if (!okLink) fail("the link must be a full web address starting with https://");

  let from = text(formData, "from", 10);
  let to = text(formData, "to", 10);
  const weeksRaw = text(formData, "weeks", 3);
  const weeks = weeksRaw ? parseInt(weeksRaw, 10) : 0;
  if (weeksRaw && !(weeks >= 1 && weeks <= 52)) fail("weeks must be a number from 1 to 52.");
  if ((from && !isDate(from)) || (to && !isDate(to))) fail("dates must be picked from the calendar.");
  if (weeks) {
    if (!from) from = todayPK();
    to = endAfterWeeks(from, weeks);
  }
  if (from && to && from > to) fail("the end date is before the start date.");

  const priority = parseInt(text(formData, "priority", 3), 10);
  if (!(priority >= MIN_PRIORITY && priority <= MAX_PRIORITY)) fail(`priority must be from ${MIN_PRIORITY} to ${MAX_PRIORITY}.`);

  const priceRaw = text(formData, "price", 12).replace(/[^\d]/g, "");
  const price = priceRaw ? Math.min(Number(priceRaw), 1e9) : null;

  const headline = text(formData, "headline", 80);
  if (def.kind === "native" && !headline) fail("a card needs a headline.");

  const image = await storeImage(formData.get("image"));
  if (image.error) fail(image.error);
  // A stored upload that does not end up in a saved booking is removed again.
  const discard = async (...imgs) => {
    try {
      await deleteImagesIfUnused(imgs.filter((x) => x?.id).map((x) => x.id));
    } catch {
      // Best effort; an unused image costs a little space, nothing more.
    }
  };
  const desktop = def.kind === "banner" ? await storeImage(formData.get("imageDesktop")) : { none: true };
  if (desktop.error) {
    await discard(image);
    fail(desktop.error);
  }

  const keep = (img) => (img?.id ? { id: img.id, type: img.type, bytes: img.bytes } : null);
  const newImage = image.none ? keep(existing?.image) : keep(image);
  if (!newImage) fail("upload an image.");
  let newDesktop = desktop.none ? keep(existing?.imageDesktop) : keep(desktop);
  if (formData.get("removeDesktop") === "yes" && desktop.none) newDesktop = null;

  const only = slot[0] === "C" ? formData.getAll("only").map(String).filter((c) => Object.hasOwn(DISCOS, c)) : [];

  const booking = {
    id: existing?.id || newBookingId(),
    slot,
    advertiser,
    href,
    alt: text(formData, "alt", 120),
    image: newImage,
    imageDesktop: def.kind === "banner" ? newDesktop : null,
    headline: def.kind === "native" ? headline : "",
    text: def.kind === "native" ? text(formData, "text", 140) : "",
    cta: def.kind === "native" ? text(formData, "cta", 30) : "",
    from,
    to,
    priority,
    price,
    note: text(formData, "note", 200),
    only: only.length === Object.keys(DISCOS).length ? [] : only,
    enabled: formData.get("enabled") === "yes",
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    await saveBooking(booking);
  } catch {
    await discard(image, desktop);
    fail("could not save. Check the database connection and try again.");
  }
  // Images this booking no longer uses (the booking itself is already saved).
  await discard(...[existing?.image, existing?.imageDesktop]
    .filter((img) => img?.id && img.id !== booking.image?.id && img.id !== booking.imageDesktop?.id));
  await refreshPages([slot]);
  back("msg", `${advertiser} ${existing ? "saved" : "added"}.${booking.enabled ? "" : " It is paused, so it is not showing."}`, { hash: anchor(booking) });
}

export async function deleteSponsor(formData) {
  if (!(await isAuthed())) redirect("/admin");
  const id = String(formData.get("bookingId") || "");
  const { bookings } = await loadSponsorData();
  const existing = bookings.find((b) => b.id === id);
  if (!existing) back("err", "That advertiser no longer exists.");
  try {
    await removeBooking(id);
    await deleteImagesIfUnused([existing.image?.id, existing.imageDesktop?.id]);
  } catch {
    back("err", `Could not remove ${existing.advertiser || "it"}. Try again.`, { hash: anchor(existing) });
  }
  await refreshPages([existing.slot]);
  back("msg", `${existing.advertiser || "Advertiser"} removed.`);
}

// Pause or restart a booking from the list without opening its form.
export async function toggleSponsor(formData) {
  if (!(await isAuthed())) redirect("/admin");
  const id = String(formData.get("bookingId") || "");
  const { bookings } = await loadSponsorData();
  const existing = bookings.find((b) => b.id === id);
  if (!existing) back("err", "That advertiser no longer exists.");
  const enabled = !existing.enabled;
  try {
    await saveBooking({ ...existing, enabled, updatedAt: new Date().toISOString() });
  } catch {
    back("err", `Could not update ${existing.advertiser}. Try again.`, { hash: anchor(existing) });
  }
  await refreshPages([existing.slot]);
  back("msg", enabled ? `${existing.advertiser} is switched on again.` : `${existing.advertiser} is paused and no longer showing.`, { hash: anchor(existing) });
}

export async function saveSponsorOptions(formData) {
  if (!(await isAuthed())) redirect("/admin");
  try {
    await saveSponsorSettings({ house: formData.get("house") === "yes" });
  } catch {
    back("err", "Could not save. Try again.");
  }
  await refreshPages(Object.keys(SLOTS));
  back("msg", formData.get("house") === "yes"
    ? "Unsold slots now show an \"Advertise here\" card."
    : "Unsold slots are now empty.");
}
