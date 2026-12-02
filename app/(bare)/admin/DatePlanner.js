"use client";
// Start date, length in weeks (or a chosen end date) and the weekly price,
// with a plain summary: "Shows from Tue 2 Dec to Mon 8 Dec 2026 · Rs 10,000".
// The server works the end date out again from the same fields.
import { useState } from "react";

const WEEKS = [1, 2, 3, 4, 6, 8, 12, 26, 52];

const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const days = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 864e5) + 1;
const nice = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const rs = (n) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

export default function DatePlanner({ today, from: from0, to: to0, price: price0, isNew }) {
  // An old booking saved without a start date keeps it empty ("from now").
  const [from, setFrom] = useState(from0 || (isNew ? today : ""));
  // New bookings start with "1 week"; an existing one keeps its end date.
  const [len, setLen] = useState(isNew ? "1" : "end");
  const [to, setTo] = useState(to0 || "");
  const [price, setPrice] = useState(price0 ? String(price0) : "");

  const start = from || today;
  const weeks = len === "end" ? 0 : Number(len);
  const end = weeks ? addDays(start, weeks * 7 - 1) : to;
  const bad = !!(end && end < start);
  const n = end && !bad ? days(start, end) : 0;
  const cost = Number(price) || 0;
  const total = weeks ? cost * weeks : n ? (cost * n) / 7 : 0;

  return (
    <div className="sp-dates">
      <div className="adm-form-row sp-dates-row">
        <label>
          <span>Start date</span>
          <input name="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>How long</span>
          <select name="weeks" value={len === "end" ? "" : len} onChange={(e) => setLen(e.target.value || "end")}>
            {WEEKS.map((w) => <option key={w} value={String(w)}>{w} week{w > 1 ? "s" : ""}</option>)}
            <option value="">{isNew ? "Pick an end date" : "Keep or pick an end date"}</option>
          </select>
        </label>
        {len === "end" ? (
          <label>
            <span>End date <em>last day it shows; empty means it never ends</em></span>
            <input name="to" type="date" value={to} min={start} onChange={(e) => setTo(e.target.value)}
              ref={(el) => el?.setCustomValidity(bad ? "The end date is before the start date." : "")} />
          </label>
        ) : null}
        <label>
          <span>Price per week <em>Rs, only you see it</em></span>
          <input name="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 5000" />
        </label>
      </div>
      <p className={bad ? "sp-summary sp-summary-bad" : "sp-summary"}>
        {bad
          ? "The end date is before the start date."
          : end
            ? <>Shows from <b>{nice(start)}</b> to <b>{nice(end)}</b> ({n} day{n > 1 ? "s" : ""}){total ? <> · total <b>{rs(total)}</b></> : null}</>
            : <>Shows from <b>{nice(start)}</b> with no end date, until you pause or remove it.</>}
      </p>
    </div>
  );
}
