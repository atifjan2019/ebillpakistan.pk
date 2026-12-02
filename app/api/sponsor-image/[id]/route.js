// Serves a sponsor creative uploaded on the admin Sponsors tab. The id is a
// hash of the image bytes, so the response never changes and is cached for a year.
import { readImage } from "../../../../lib/sponsorStore";

export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  const { id } = await params;
  let img = null;
  try {
    img = await readImage(id);
  } catch {
    img = null;
  }
  if (!img) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(img.body, {
    headers: {
      "Content-Type": img.type,
      "Content-Length": String(img.body.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
