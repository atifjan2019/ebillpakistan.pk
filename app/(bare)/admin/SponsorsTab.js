// The Sponsors tab of /admin, in four simple screens:
//   list    (default)       every advertiser as a card, with Edit / Pause / Remove
//   new     ?v=new          pick a place on the site, then fill one short form
//   edit    ?v=edit&id=…    the same form, filled in, plus that advertiser's numbers
//   reports ?v=reports      top pages and top advertisers by views or clicks
// Each place can hold several advertisers; every page view shows one of the
// live ones, picked in proportion to its priority.
import {
  SLOTS, SLOT_IDS, bookingStatus, viewShares, priorityOf, imageUrl, todayPK,
  MAX_IMAGE_BYTES, MIN_PRIORITY, MAX_PRIORITY,
} from "../../../lib/sponsors";
import { DISCOS } from "../../../lib/discos";
import { codeFromSlug } from "../../../lib/companies";
import { saveSponsor, deleteSponsor, toggleSponsor, saveSponsorOptions } from "./sponsorActions";
import ImagePicker from "./ImagePicker";
import DatePlanner from "./DatePlanner";
import ConfirmButton from "./ConfirmButton";

const BASE = "/admin?tab=sponsors";
const STATUS = {
  live: ["Showing now", "sp-pill sp-pill-live"],
  scheduled: ["Starts later", "sp-pill sp-pill-soon"],
  ended: ["Finished", "sp-pill sp-pill-ended"],
  off: ["Paused", "sp-pill sp-pill-off"],
  incomplete: ["Needs details", "sp-pill sp-pill-ended"],
};
const ORDER = { live: 0, scheduled: 1, off: 2, incomplete: 3, ended: 4 };

const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "");
const fmtY = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 864e5);
const size = ([w, h]) => `${w} × ${h}`;
const n = (x) => Number(x || 0).toLocaleString("en-PK");
const rs = (x) => `Rs ${Number(x || 0).toLocaleString("en-PK")}`;
const rate = (clicks, views) => (views ? `${((clicks / views) * 100).toFixed(1)}%` : "0%");
const ZERO = { thisMonth: 0, lastMonth: 0, all: 0 };

// "2 Dec to 8 Dec · 3 days left", "Starts 5 Dec", "Finished 1 Dec 2026" ...
function when(b, status, today) {
  if (status === "scheduled") return `Starts ${fmt(b.from)}${b.to ? `, ends ${fmt(b.to)}` : ""}`;
  if (status === "ended") return `Finished ${fmtY(b.to)}`;
  if (!b.to) return b.from ? `Since ${fmt(b.from)}, no end date` : "No end date";
  const left = daysBetween(today, b.to) + 1;
  return `${fmt(b.from) || "Now"} to ${fmt(b.to)}${status === "live" ? ` · ${left} day${left === 1 ? "" : "s"} left` : ""}`;
}

// The size an advertiser should send for this place, in plain words.
function sizeText(def) {
  if (def.kind === "native") return "Card: picture 640 × 360 + headline";
  return `Phone ${size(def.mobile)} · Computer ${size(def.desktop)}`;
}

// A small drawing of the space's shape, so the size is obvious at a glance.
function Shape({ def }) {
  const [w, h] = def.kind === "native" ? [640, 360] : def.mobile;
  return (
    <span className="sp-shape" style={{ aspectRatio: `${w} / ${h}`, width: Math.round(Math.min(96, Math.max(60, (w / h) * 44))) }}>
      {def.kind === "native" ? "card" : size(def.mobile)}
    </span>
  );
}

function Messages({ msg, err }) {
  return (
    <>
      {msg && <div className="adm-banner adm-banner-ok" role="status">{msg}</div>}
      {err && <div className="adm-banner adm-banner-err" role="alert">{err}</div>}
    </>
  );
}

function Nav({ v }) {
  return (
    <div className="sp-nav">
      <a href={BASE} className={v === "list" ? "active" : undefined}>Advertisers</a>
      <a href={`${BASE}&v=reports`} className={v === "reports" ? "active" : undefined}>Reports</a>
      <a href={`${BASE}&v=new`} className="btn btn-primary sp-add">+ Add advertiser</a>
    </div>
  );
}

// ---------- list ----------

function ListView({ all, shares, data, today }) {
  const live = all.filter((x) => x.status === "live");
  const views = all.reduce((s, x) => s + x.c.views.thisMonth, 0);
  const clicks = all.reduce((s, x) => s + x.c.clicks.thisMonth, 0);
  const weekly = live.reduce((s, x) => s + (Number(x.b.price) || 0), 0);
  const sorted = [...all].sort((a, b) => ORDER[a.status] - ORDER[b.status] || SLOT_IDS.indexOf(a.b.slot) - SLOT_IDS.indexOf(b.b.slot));
  const ended = sorted.filter((x) => x.status === "ended");
  const current = sorted.filter((x) => x.status !== "ended");

  return (
    <>
      <div className="adm-stats">
        <div className="adm-stat"><div className="lbl">Showing now</div><div className="num">{live.length}</div></div>
        <div className="adm-stat"><div className="lbl">Views this month</div><div className="num">{n(views)}</div></div>
        <div className="adm-stat"><div className="lbl">Clicks this month</div><div className="num">{n(clicks)}</div></div>
        <div className="adm-stat"><div className="lbl">Income per week</div><div className="num">{rs(weekly)}</div></div>
      </div>

      <div className="adm-panel">
        <h2>Your advertisers <span className="adm-count">{current.length}</span></h2>
        {current.length ? (
          <div className="sp-list">
            {current.map((x) => <AdCard key={x.b.id} {...x} share={shares[x.b.slot][x.b.id]} today={today} />)}
          </div>
        ) : (
          <div className="sp-empty">
            <p><b>No advertisers yet.</b> Add one and its banner goes live on the site within a minute.</p>
            <a href={`${BASE}&v=new`} className="btn btn-primary">+ Add your first advertiser</a>
          </div>
        )}
        {ended.length > 0 && (
          <details className="sp-ended">
            <summary>Finished ({ended.length})</summary>
            <div className="sp-list">
              {ended.map((x) => <AdCard key={x.b.id} {...x} share={0} today={today} />)}
            </div>
          </details>
        )}
      </div>

      <div className="adm-panel">
        <h2>Places on the site</h2>
        <p className="adm-agent-blurb">Tap a place to add an advertiser there. A place can hold several advertisers: they take turns, one per page view.</p>
        <PlaceGrid all={all} />
      </div>

      <details className="adm-panel sp-settings">
        <summary>Settings and how counting works</summary>
        <form action={saveSponsorOptions} className="adm-form">
          <label className="adm-check">
            <input type="checkbox" name="house" value="yes" defaultChecked={data.settings.house} />
            Show an &quot;Advertise on eBill Pakistan&quot; box in empty places (keep this off while AdSense is reviewing the site)
          </label>
          <div className="adm-form-actions"><button type="submit" className="btn btn-ghost">Save setting</button></div>
        </form>
        <ul className="sp-help">
          <li>A <b>view</b> is counted when at least half the banner is on screen. A <b>click</b> is counted once per visitor every ten minutes. Search engine bots are not counted.</li>
          <li>Dates are Pakistan time and include both the first and last day.</li>
          <li>Saved changes reach the site within about a minute. Start and end dates take effect within the hour.</li>
          <li>Every banner is marked &quot;Sponsored&quot; and its link is marked as paid, as Google requires.</li>
        </ul>
      </details>
    </>
  );
}

function AdCard({ b, status, c, share, today }) {
  const def = SLOTS[b.slot];
  const [label, cls] = STATUS[status];
  return (
    <article className="sp-card" id={`b-${b.id}`}>
      <a href={`${BASE}&v=edit&id=${b.id}`} className="sp-card-img" aria-label={`Edit ${b.advertiser}`}>
        {b.image?.id ? <img src={imageUrl(b.image)} alt="" loading="lazy" /> : <span>No image</span>}
      </a>
      <div className="sp-card-main">
        <div className="sp-card-top">
          <b className="sp-card-name">{b.advertiser}</b>
          <span className={cls}>{label}</span>
        </div>
        <div className="sp-card-place">{def.name}</div>
        <div className="sp-card-meta">
          <span>{when(b, status, today)}</span>
          {b.price ? <span>{rs(b.price)} / week</span> : null}
          {status === "live" && share < 1 ? <span>Gets {Math.round(share * 100)}% of views here</span> : null}
        </div>
        <div className="sp-card-nums">
          <span><b>{n(c.views.thisMonth)}</b> {c.views.thisMonth === 1 ? "view" : "views"}</span>
          <span><b>{n(c.clicks.thisMonth)}</b> {c.clicks.thisMonth === 1 ? "click" : "clicks"}</span>
          <span className="sp-muted">this month</span>
        </div>
      </div>
      <div className="sp-card-actions">
        <a href={`${BASE}&v=edit&id=${b.id}`} className="sp-btn">Edit</a>
        {status !== "ended" && status !== "incomplete" && (
          <form action={toggleSponsor}>
            <input type="hidden" name="bookingId" value={b.id} />
            <button type="submit" className="sp-btn">{b.enabled ? "Pause" : "Switch on"}</button>
          </form>
        )}
        <form action={deleteSponsor}>
          <input type="hidden" name="bookingId" value={b.id} />
          <ConfirmButton className="sp-btn sp-btn-danger" message={`Remove ${b.advertiser}? Its banner and numbers are deleted for good.`}>Remove</ConfirmButton>
        </form>
      </div>
    </article>
  );
}

function PlaceGrid({ all }) {
  return (
    <div className="sp-places">
      {SLOT_IDS.map((id) => {
        const def = SLOTS[id];
        const live = all.filter((x) => x.b.slot === id && x.status === "live").length;
        return (
          <a key={id} href={`${BASE}&v=new&slot=${id}`} className="sp-place">
            <Shape def={def} />
            <span className="sp-place-text">
              <b>{def.name}</b>
              <span>{sizeText(def)}</span>
              <span className={live ? "sp-place-busy" : "sp-place-free"}>{live ? `${live} showing` : "Empty"}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

// ---------- add / edit ----------

function NewView({ slot, all, today }) {
  if (!SLOTS[slot]) {
    return (
      <div className="adm-panel">
        <h2>Step 1 of 2: where should it show?</h2>
        <p className="adm-agent-blurb">Pick a place. The sizes tell you what image to ask the advertiser for.</p>
        <PlaceGrid all={all} />
        <p className="sp-back"><a href={BASE}>Cancel</a></p>
      </div>
    );
  }
  const def = SLOTS[slot];
  return (
    <div className="adm-panel">
      <h2>Step 2 of 2: advertiser details</h2>
      <p className="sp-where">
        Showing on: <b>{def.name}</b> ({def.position.toLowerCase()}) · <a href={`${BASE}&v=new`}>change</a>
      </p>
      <BookingForm slot={slot} def={def} b={null} today={today} />
    </div>
  );
}

function EditView({ x, share, today }) {
  if (!x) {
    return (
      <div className="adm-panel">
        <p className="adm-empty">That advertiser no longer exists.</p>
        <p className="sp-back"><a href={BASE}>Back to advertisers</a></p>
      </div>
    );
  }
  const { b, status, c } = x;
  const def = SLOTS[b.slot];
  const [label, cls] = STATUS[status];
  return (
    <>
      <div className="adm-panel">
        <h2>{b.advertiser} <span className={cls}>{label}</span></h2>
        <p className="sp-where">
          Showing on: <b>{def.name}</b> · {when(b, status, today)}
          {status === "live" && share < 1 ? ` · gets ${Math.round(share * 100)}% of views here` : ""}
        </p>
        <div className="sp-numbers">
          <div><span>Views this month</span><b>{n(c.views.thisMonth)}</b><em>{n(c.views.lastMonth)} last month · {n(c.views.all)} in total</em></div>
          <div><span>Clicks this month</span><b>{n(c.clicks.thisMonth)}</b><em>{n(c.clicks.lastMonth)} last month · {n(c.clicks.all)} in total</em></div>
          <div><span>Click rate</span><b>{rate(c.clicks.all, c.views.all)}</b><em>clicks per 100 views, all time</em></div>
        </div>
      </div>
      <div className="adm-panel">
        <h2>Edit details</h2>
        <BookingForm slot={b.slot} def={def} b={b} today={today} />
      </div>
      <div className="adm-panel sp-danger">
        <form action={deleteSponsor}>
          <input type="hidden" name="bookingId" value={b.id} />
          <ConfirmButton className="sp-btn sp-btn-danger" message={`Remove ${b.advertiser}? Its banner and numbers are deleted for good.`}>Remove this advertiser</ConfirmButton>
          <span className="adm-static-note">Deletes the banner and its numbers. Other advertisers keep running.</span>
        </form>
      </div>
    </>
  );
}

// One form for adding and editing. Only name, link and image are needed;
// everything else has a sensible default or sits under "More options".
function BookingForm({ slot, def, b, today }) {
  const banner = def.kind === "banner";
  return (
    <form action={saveSponsor} className="adm-form sp-form">
      {b ? <input type="hidden" name="bookingId" value={b.id} /> : <input type="hidden" name="slot" value={slot} />}

      <fieldset className="sp-step">
        <legend><span>1</span> Advertiser</legend>
        <div className="adm-form-row sp-row-2">
          <label>
            <span>Business name</span>
            <input name="advertiser" defaultValue={b?.advertiser || ""} maxLength={60} required placeholder="e.g. Sun Power Solar" />
          </label>
          <label>
            <span>Their website or WhatsApp link <em>where a tap goes</em></span>
            <input name="href" type="url" defaultValue={b?.href || ""} required placeholder="https://..." />
          </label>
        </div>
      </fieldset>

      <fieldset className="sp-step">
        <legend><span>2</span> {banner ? "Banner" : "Card"}</legend>
        {banner ? (
          <>
            <ImagePicker name="image" max={MAX_IMAGE_BYTES} required={!b?.image?.id} current={imageUrl(b?.image)}
              want={def.mobile} label={`Phone banner, ${size(def.mobile)}`}
              hint={`Send ${size(def.mobile)}, or ${def.mobile[0] * 2} × ${def.mobile[1] * 2} for sharper phones. Under ${MAX_IMAGE_BYTES / 1024} KB.`} />
            <ImagePicker name="imageDesktop" max={MAX_IMAGE_BYTES} current={imageUrl(b?.imageDesktop)}
              want={def.desktop} label={`Computer banner, ${size(def.desktop)} (optional)`}
              hint="Without it, computers show the phone banner." />
            {b?.imageDesktop?.id && (
              <label className="adm-check"><input type="checkbox" name="removeDesktop" value="yes" /> Remove the computer banner</label>
            )}
          </>
        ) : (
          <>
            <ImagePicker name="image" max={MAX_IMAGE_BYTES} required={!b?.image?.id} current={imageUrl(b?.image)}
              want={[640, 360]} label="Card picture, 640 × 360" hint={`A photo or logo. Under ${MAX_IMAGE_BYTES / 1024} KB.`} />
            <div className="adm-form-row">
              <label>
                <span>Headline</span>
                <input name="headline" defaultValue={b?.headline || ""} maxLength={80} required placeholder="Cut your bill with rooftop solar" />
              </label>
              <label>
                <span>One line of text <em>optional</em></span>
                <input name="text" defaultValue={b?.text || ""} maxLength={140} placeholder="Free site survey in Lahore." />
              </label>
              <label>
                <span>Button words <em>optional</em></span>
                <input name="cta" defaultValue={b?.cta || ""} maxLength={30} placeholder="Get a quote" />
              </label>
            </div>
          </>
        )}
      </fieldset>

      <fieldset className="sp-step">
        <legend><span>3</span> Dates and price</legend>
        <DatePlanner today={today} from={b?.from} to={b?.to} price={b?.price} isNew={!b} />
      </fieldset>

      <details className="sp-more">
        <summary>More options</summary>
        <div className="sp-more-body">
          <div className="adm-form-row">
            <label>
              <span>How often it shows <em>when sharing a place</em></span>
              <select name="priority" defaultValue={String(b ? priorityOf(b) : 1)}>
                {Array.from({ length: MAX_PRIORITY - MIN_PRIORITY + 1 }, (_, i) => i + MIN_PRIORITY).map((p) => (
                  <option key={p} value={p}>{p === 1 ? "Normal" : `${p} times as often`}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Image description <em>read out to blind visitors</em></span>
              <input name="alt" defaultValue={b?.alt || ""} maxLength={120} placeholder="Sun Power Solar: 10% off panels" />
            </label>
            <label>
              <span>Private note <em>only you see it</em></span>
              <input name="note" defaultValue={b?.note || ""} maxLength={200} placeholder="Paid by JazzCash on 2 Dec" />
            </label>
          </div>
          {slot[0] === "C" && (
            <fieldset className="adm-sp-only">
              <legend>Only on some company pages? <em>leave all unticked for every company</em></legend>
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
            <input type="checkbox" name="enabled" value="yes" defaultChecked={b ? !!b.enabled : true} /> Show on the site (untick to pause)
          </label>
        </div>
      </details>

      <div className="adm-form-actions sp-actions">
        <button type="submit" className="btn btn-primary">{b ? "Save changes" : "Add advertiser"}</button>
        <a href={BASE} className="btn btn-ghost">Cancel</a>
      </div>
    </form>
  );
}

// ---------- reports ----------

const PERIODS = [["month", "This month"], ["last", "Last month"], ["all", "All time"]];
const PERIOD_FIELD = { month: "thisMonth", last: "lastMonth", all: "all" };

// "/lesco-bill-check" -> "LESCO page", a post path -> its title.
function pageLabel(path, titles) {
  if (path === "/") return "Home page";
  if (path === "/blog") return "Blog list";
  if (titles[path]) return titles[path];
  const code = codeFromSlug(path.slice(1));
  if (code && DISCOS[code]) return `${DISCOS[code][0]} page`;
  return path;
}

function RankTable({ rows, name, cell, rowKey }) {
  if (!rows.length) return <p className="adm-empty">Nothing counted in this period yet.</p>;
  return (
    <div className="adm-table-wrap">
      <table className="adm-table adm-sp-rank">
        <thead><tr><th>#</th><th>{name}</th><th>Views</th><th>Clicks</th><th>Click rate</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey(r)}>
              <td>{i + 1}</td><td>{cell(r)}</td><td>{n(r.views)}</td><td>{n(r.clicks)}</td><td>{rate(r.clicks, r.views)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Reports({ rank, all }) {
  const { rk, by, months, pages, titles } = rank;
  const other = by === "views" ? "clicks" : "views";
  const link = (r, b) => `${BASE}&v=reports&rk=${r}&by=${b}`;
  const sortRows = (rows) => [...rows].sort((a, b) => b[by] - a[by] || b[other] - a[other]);
  const pageRows = sortRows(pages).slice(0, 25);
  const field = PERIOD_FIELD[rk];
  const adRows = sortRows(all.map(({ b, c }) => ({ b, views: c.views[field], clicks: c.clicks[field] }))).filter((r) => r.views || r.clicks);
  const label = rk === "all" ? "all time" : rk === "month" ? `this month (${months.month})` : `last month (${months.last})`;

  return (
    <div className="adm-panel" id="rankings">
      <h2>Reports <span className="adm-more">{label}</span></h2>
      <div className="adm-sp-tabs">
        {PERIODS.map(([k, t]) => <a key={k} href={link(k, by)} className={rk === k ? "active" : undefined}>{t}</a>)}
        <span className="adm-sp-sep" />
        <a href={link(rk, "views")} className={by === "views" ? "active" : undefined}>Most viewed</a>
        <a href={link(rk, "clicks")} className={by === "clicks" ? "active" : undefined}>Most clicked</a>
      </div>
      <div className="adm-cols">
        <div>
          <h3 className="adm-sp-h3">Best pages for banners</h3>
          <RankTable rows={pageRows} name="Page" rowKey={(r) => r.path}
            cell={(r) => <a href={r.path} target="_blank" rel="noreferrer" title={r.path}>{pageLabel(r.path, titles)}</a>} />
        </div>
        <div>
          <h3 className="adm-sp-h3">Advertisers</h3>
          <RankTable rows={adRows} name="Advertiser" rowKey={(r) => r.b.id}
            cell={(r) => <a href={`${BASE}&v=edit&id=${r.b.id}`}>{r.b.advertiser}</a>} />
        </div>
      </div>
    </div>
  );
}

// ---------- tab ----------

export default function SponsorsTab({ data, counts, rank, msg, err, view = {} }) {
  const today = todayPK();
  const all = data.bookings.map((b) => ({ b, status: bookingStatus(b, today), c: counts[b.id] || { clicks: ZERO, views: ZERO } }));
  const shares = Object.fromEntries(SLOT_IDS.map((id) => [id, viewShares(all.filter((x) => x.b.slot === id && x.status === "live").map((x) => x.b))]));
  const v = ["new", "edit", "reports"].includes(view.v) ? view.v : "list";
  const editing = v === "edit" ? all.find((x) => x.b.id === view.id) : null;

  return (
    <>
      <Nav v={v} />
      <Messages msg={msg} err={err} />
      {v === "list" && <ListView all={all} shares={shares} data={data} today={today} />}
      {v === "new" && <NewView slot={view.slot} all={all} today={today} />}
      {v === "edit" && <EditView x={editing} share={editing ? shares[editing.b.slot][editing.b.id] : 0} today={today} />}
      {v === "reports" && <Reports rank={rank} all={all} />}
    </>
  );
}
