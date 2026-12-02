// The Sponsors tab of /admin. Each slot can hold several advertisers; every
// page view shows one of the live ones, picked in proportion to its priority.
import {
  SLOTS, SLOT_IDS, bookingStatus, viewShares, priorityOf, imageUrl, todayPK,
  MAX_IMAGE_BYTES, MIN_PRIORITY, MAX_PRIORITY,
} from "../../../lib/sponsors";
import { DISCOS } from "../../../lib/discos";
import { codeFromSlug } from "../../../lib/companies";
import { saveSponsor, deleteSponsor, saveSponsorOptions } from "./sponsorActions";
import ImageInput from "./ImageInput";

const STATUS = {
  live: ["Live", "adm-chip adm-chip-api"],
  scheduled: ["Scheduled", "adm-chip adm-chip-live"],
  ended: ["Ended", "adm-chip adm-chip-err"],
  off: ["Switched off", "adm-chip"],
  incomplete: ["Incomplete", "adm-chip adm-chip-err"],
};

const fmtDate = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const dates = (b) => `${fmtDate(b.from) || "Now"} to ${fmtDate(b.to) || "no end"}`;
const size = ([w, h]) => `${w} × ${h}`;
const kb = (b) => (b ? `${Math.round(b / 1024)} KB` : "");
const pct = (x) => `${Math.round(x * 100)}%`;
const ctr = (c) => (c.views.all ? `${((c.clicks.all / c.views.all) * 100).toFixed(1)}%` : "—");
const rs = (n) => (n ? `Rs ${Number(n).toLocaleString("en-PK")}` : "—");
const ZERO = { thisMonth: 0, lastMonth: 0, all: 0 };

function StatusChip({ status }) {
  const [label, cls] = STATUS[status];
  return <span className={cls}>{label}</span>;
}

// Add form when `b` is null, edit form otherwise.
function BookingForm({ slot, def, b }) {
  return (
    <form action={saveSponsor} className="adm-form">
      {b ? <input type="hidden" name="bookingId" value={b.id} /> : <input type="hidden" name="slot" value={slot} />}
      <div className="adm-form-row">
        <label>
          <span>Advertiser</span>
          <input name="advertiser" defaultValue={b?.advertiser || ""} maxLength={60} required placeholder="Acme Solar" />
        </label>
        <label>
          <span>Link <em>where a click goes</em></span>
          <input name="href" type="url" defaultValue={b?.href || ""} required placeholder="https://..." />
        </label>
        <label>
          <span>Image description <em>for screen readers</em></span>
          <input name="alt" defaultValue={b?.alt || ""} maxLength={120} placeholder="Acme Solar: 10% off rooftop panels" />
        </label>
      </div>

      {def.kind === "native" && (
        <div className="adm-form-row">
          <label>
            <span>Headline</span>
            <input name="headline" defaultValue={b?.headline || ""} maxLength={80} required placeholder="Cut your bill with rooftop solar" />
          </label>
          <label>
            <span>Text <em>optional</em></span>
            <input name="text" defaultValue={b?.text || ""} maxLength={140} placeholder="Free site survey in Lahore and Islamabad." />
          </label>
          <label>
            <span>Button label <em>optional</em></span>
            <input name="cta" defaultValue={b?.cta || ""} maxLength={30} placeholder="Get a quote" />
          </label>
        </div>
      )}

      <div className="adm-form-row">
        <label>
          <span>{def.kind === "banner" ? `Phone image ${size(def.mobile)}` : "Card image"} <em>{b?.image?.id ? "leave empty to keep" : "required"}</em></span>
          <ImageInput name="image" max={MAX_IMAGE_BYTES} required={!b?.image?.id} />
        </label>
        {def.kind === "banner" && (
          <label>
            <span>Desktop image {size(def.desktop)} <em>{b?.imageDesktop?.id ? "leave empty to keep" : "optional"}</em></span>
            <ImageInput name="imageDesktop" max={MAX_IMAGE_BYTES} />
          </label>
        )}
      </div>
      {b?.imageDesktop?.id && (
        <label className="adm-check">
          <input type="checkbox" name="removeDesktop" value="yes" /> Remove the desktop image
        </label>
      )}

      <div className="adm-form-row">
        <label>
          <span>Start date <em>empty means today</em></span>
          <input name="from" type="date" defaultValue={b?.from || ""} />
        </label>
        <label>
          <span>Weeks booked <em>sets the end date for you</em></span>
          <input name="weeks" type="number" min="1" max="52" step="1" inputMode="numeric" placeholder="e.g. 1" />
        </label>
        <label>
          <span>End date <em>last day shown; empty means no end</em></span>
          <input name="to" type="date" defaultValue={b?.to || ""} />
        </label>
      </div>

      <div className="adm-form-row">
        <label>
          <span>Priority <em>{MIN_PRIORITY} to {MAX_PRIORITY}; 2 shows twice as often as 1</em></span>
          <input name="priority" type="number" min={MIN_PRIORITY} max={MAX_PRIORITY} step="1" required defaultValue={b ? priorityOf(b) : 1} />
        </label>
        <label>
          <span>Price per week <em>Rs, for your records</em></span>
          <input name="price" inputMode="numeric" defaultValue={b?.price || ""} placeholder="e.g. 5000" />
        </label>
        <label>
          <span>Note <em>only you see this</em></span>
          <input name="note" defaultValue={b?.note || ""} maxLength={200} placeholder="Paid by JazzCash, 2 Dec" />
        </label>
      </div>

      {slot[0] === "C" && (
        <fieldset className="adm-sp-only">
          <legend>Show on <em>tick none for every company page</em></legend>
          <div className="adm-checks">
            {Object.entries(DISCOS).map(([code, [abbr]]) => (
              <label className="adm-check" key={code}>
                <input type="checkbox" name="only" value={code} defaultChecked={!!b?.only?.includes(code)} /> {abbr}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="adm-check">
        <input type="checkbox" name="enabled" value="yes" defaultChecked={b ? !!b.enabled : true} /> Show this banner
      </label>

      <div className="adm-form-actions">
        <button type="submit" className="btn btn-primary">{b ? "Save changes" : "Add advertiser"}</button>
        {b && (
          <span className="adm-form-note">
            Last saved {new Date(b.updatedAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })} PKT
          </span>
        )}
      </div>
    </form>
  );
}

const PERIODS = [["month", "This month"], ["last", "Last month"], ["all", "All time"]];
const PERIOD_FIELD = { month: "thisMonth", last: "lastMonth", all: "all" };

// "/lesco-bill-check" -> "LESCO page", a post path -> its title.
function pageLabel(path, titles) {
  if (path === "/") return "Home page";
  if (path === "/blog") return "Blog index";
  if (titles[path]) return titles[path];
  const code = codeFromSlug(path.slice(1));
  if (code && DISCOS[code]) return `${DISCOS[code][0]} page`;
  return path;
}

// Top pages and top advertisers for the chosen period, sorted by views or clicks.
function Rankings({ rank, all }) {
  const { rk, by, months, pages, titles } = rank;
  const other = by === "views" ? "clicks" : "views";
  const link = (r, b) => `/admin?tab=sponsors&rk=${r}&by=${b}#rankings`;
  const sortRows = (rows) => [...rows].sort((a, b) => b[by] - a[by] || b[other] - a[other]);
  const pageRows = sortRows(pages).slice(0, 25);
  const field = PERIOD_FIELD[rk];
  const adRows = sortRows(all.map(({ b, c }) => ({ b, views: c.views[field], clicks: c.clicks[field] })))
    .filter((r) => r.views || r.clicks);
  const rate = (r) => (r.views ? `${((r.clicks / r.views) * 100).toFixed(1)}%` : "—");
  const label = rk === "all" ? "all time" : rk === "month" ? `this month (${months.month})` : `last month (${months.last})`;
  return (
    <div className="adm-panel" id="rankings">
      <h2>Rankings <span className="adm-more">{label}</span></h2>
      <div className="adm-sp-tabs">
        {PERIODS.map(([k, t]) => <a key={k} href={link(k, by)} className={rk === k ? "active" : undefined}>{t}</a>)}
        <span className="adm-sp-sep" />
        <a href={link(rk, "views")} className={by === "views" ? "active" : undefined}>Most viewed</a>
        <a href={link(rk, "clicks")} className={by === "clicks" ? "active" : undefined}>Most clicked</a>
      </div>
      <div className="adm-cols">
        <div>
          <h3 className="adm-sp-h3">Top pages</h3>
          {pageRows.length ? (
            <div className="adm-table-wrap">
              <table className="adm-table adm-sp-rank">
                <thead><tr><th>#</th><th>Page</th><th>Views</th><th>Clicks</th><th>Click rate</th></tr></thead>
                <tbody>
                  {pageRows.map((r, i) => (
                    <tr key={r.path}>
                      <td>{i + 1}</td>
                      <td><a href={r.path} target="_blank" rel="noreferrer" title={r.path}>{pageLabel(r.path, titles)}</a></td>
                      <td>{r.views.toLocaleString()}</td>
                      <td>{r.clicks.toLocaleString()}</td>
                      <td>{rate(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="adm-empty">No sponsor views or clicks in this period yet.</p>}
        </div>
        <div>
          <h3 className="adm-sp-h3">Top advertisers</h3>
          {adRows.length ? (
            <div className="adm-table-wrap">
              <table className="adm-table adm-sp-rank">
                <thead><tr><th>#</th><th>Advertiser</th><th>Slot</th><th>Views</th><th>Clicks</th><th>Click rate</th></tr></thead>
                <tbody>
                  {adRows.map((r, i) => (
                    <tr key={r.b.id}>
                      <td>{i + 1}</td>
                      <td><a href={`#b-${r.b.id}`}>{r.b.advertiser}</a></td>
                      <td>{r.b.slot}</td>
                      <td>{r.views.toLocaleString()}</td>
                      <td>{r.clicks.toLocaleString()}</td>
                      <td>{rate(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="adm-empty">No sponsor views or clicks in this period yet.</p>}
        </div>
      </div>
      <p className="adm-static-note" style={{ marginTop: 10 }}>
        Page counts start from this update; earlier views and clicks are counted for the advertiser only.
      </p>
    </div>
  );
}

export default function SponsorsTab({ data, counts, rank, msg, err }) {
  const today = todayPK();
  const all = data.bookings.map((b) => ({ b, status: bookingStatus(b, today), c: counts[b.id] || { clicks: ZERO, views: ZERO } }));
  const bySlot = Object.fromEntries(SLOT_IDS.map((id) => [id, all.filter((x) => x.b.slot === id)]));
  const shares = Object.fromEntries(SLOT_IDS.map((id) => [id, viewShares(bySlot[id].filter((x) => x.status === "live").map((x) => x.b))]));

  return (
    <>
      {msg && <div className="adm-banner adm-banner-ok">{msg}</div>}
      {err && <div className="adm-banner adm-banner-err">{err}</div>}

      <Rankings rank={rank} all={all} />

      <div className="adm-panel">
        <h2>All bookings <span className="adm-count">{all.length}</span></h2>
        {all.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>Slot</th><th>Advertiser</th><th>Status</th><th>Share of views</th><th>Dates</th><th>Per week</th><th>Views</th><th>Clicks</th><th>Click rate</th></tr>
              </thead>
              <tbody>
                {all.map(({ b, status, c }) => (
                  <tr key={b.id}>
                    <td><b>{b.slot}</b></td>
                    <td><a href={`#b-${b.id}`}>{b.advertiser}</a></td>
                    <td><StatusChip status={status} /></td>
                    <td>{status === "live" ? `${pct(shares[b.slot][b.id])} (priority ${priorityOf(b)})` : "—"}</td>
                    <td>{dates(b)}</td>
                    <td>{rs(b.price)}</td>
                    <td>{c.views.all.toLocaleString()}</td>
                    <td>{c.clicks.all.toLocaleString()}</td>
                    <td>{ctr(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="adm-empty">No advertisers yet. Add one to any slot below.</p>}
        <p className="adm-static-note" style={{ marginTop: 10 }}>
          Every page view shows one live advertiser per slot, picked at random in proportion to priority, so equal
          priorities get equal views. A view is counted when the banner is at least half on screen; clicks are counted
          once per visitor every ten minutes, and search engine bots are not counted. Dates are Pakistan time and
          include both days. Changes reach the site within a minute; start and end dates within the hour.
        </p>
        <form action={saveSponsorOptions} className="adm-form">
          <label className="adm-check">
            <input type="checkbox" name="house" value="yes" defaultChecked={data.settings.house} />
            Show an &quot;Advertise on eBill Pakistan&quot; card in slots with no live advertiser (links to the contact page)
          </label>
          <div className="adm-form-actions"><button type="submit" className="btn btn-ghost">Save</button></div>
        </form>
      </div>

      {SLOT_IDS.map((id) => {
        const def = SLOTS[id];
        const rows = bySlot[id];
        const liveCount = rows.filter((x) => x.status === "live").length;
        return (
          <div className="adm-panel" id={`slot-${id}`} key={id}>
            <h2>
              {id} · {def.page}
              <span className={liveCount ? "adm-chip adm-chip-api" : "adm-chip"}>{liveCount ? `${liveCount} live` : "Unsold"}</span>
            </h2>
            <p className="adm-agent-blurb">
              {def.position}.{" "}
              {def.kind === "banner"
                ? <>Phone image <b>{size(def.mobile)}</b>, desktop image <b>{size(def.desktop)}</b>. Without a desktop image the phone image is used on every screen.</>
                : <>A card with an image (16:9 works best, e.g. 640 × 360), a headline, a line of text and a button label.</>}
              {" "}JPG, WebP, PNG or GIF, {MAX_IMAGE_BYTES / 1024} KB at most. No flashing animation.
              {id[0] === "C" && " An advertiser limited to some companies only shares views on those companies' pages."}
            </p>

            {rows.map(({ b, status, c }) => (
              <details className="adm-sp-booking" id={`b-${b.id}`} key={b.id}>
                <summary>
                  <b>{b.advertiser}</b> <StatusChip status={status} />
                  <span className="adm-static-note">
                    {status === "live" ? `${pct(shares[id][b.id])} of views · ` : ""}{dates(b)} · {c.views.thisMonth.toLocaleString()} views and {c.clicks.thisMonth.toLocaleString()} clicks this month
                  </span>
                </summary>
                <div className="adm-sp-previews">
                  <figure>
                    <img src={imageUrl(b.image)} alt="" />
                    <figcaption>{def.kind === "banner" ? "Phone" : "Card image"} · {kb(b.image?.bytes)}</figcaption>
                  </figure>
                  {b.imageDesktop?.id && (
                    <figure>
                      <img src={imageUrl(b.imageDesktop)} alt="" />
                      <figcaption>Desktop · {kb(b.imageDesktop.bytes)}</figcaption>
                    </figure>
                  )}
                  <dl className="adm-sp-stats">
                    <dt>Views</dt><dd>{c.views.thisMonth.toLocaleString()} this month · {c.views.lastMonth.toLocaleString()} last month · {c.views.all.toLocaleString()} in total</dd>
                    <dt>Clicks</dt><dd>{c.clicks.thisMonth.toLocaleString()} this month · {c.clicks.lastMonth.toLocaleString()} last month · {c.clicks.all.toLocaleString()} in total ({ctr(c)})</dd>
                    {b.note && (<><dt>Note</dt><dd>{b.note}</dd></>)}
                  </dl>
                </div>
                <BookingForm slot={id} def={def} b={b} />
                <form action={deleteSponsor} className="adm-sp-remove">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <button type="submit" className="btn btn-ghost">Remove {b.advertiser}</button>
                  <span className="adm-static-note">Deletes this booking and its images. Other advertisers in {id} keep running.</span>
                </form>
              </details>
            ))}

            <details className="adm-sp-booking adm-sp-add" open={!rows.length}>
              <summary><b>+ Add an advertiser to {id}</b></summary>
              <BookingForm slot={id} def={def} b={null} />
            </details>
          </div>
        );
      })}
    </>
  );
}
