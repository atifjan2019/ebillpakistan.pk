"use client";
// Image upload with a preview. It shows the picked file at once with its size
// in pixels and KB, refuses a file over the limit before the form is sent,
// and warns (without blocking) when the shape does not match the space, since
// the site crops a banner to fit.
import { useEffect, useRef, useState } from "react";

const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;

export default function ImagePicker({ name, max, required, current, want, label, hint }) {
  const input = useRef(null);
  const latest = useRef(0); // ignores a slow preview of a file already replaced
  const [pick, setPick] = useState(null); // { url, w, h, bytes, error, warn }

  useEffect(() => () => pick?.url && URL.revokeObjectURL(pick.url), [pick]);

  function onChange(e) {
    const f = e.target.files?.[0];
    if (!f) {
      latest.current++;
      e.target.setCustomValidity("");
      setPick(null);
      return;
    }
    const url = URL.createObjectURL(f);
    const token = ++latest.current;
    const tooBig = f.size > max;
    const error = tooBig ? `This file is ${kb(f.size)}. The limit is ${kb(max)}: save it smaller (WebP or JPG at 80% quality usually works).` : "";
    e.target.setCustomValidity(error);
    if (error) e.target.reportValidity();
    const img = new Image();
    img.onload = () => {
      if (token !== latest.current) return URL.revokeObjectURL(url);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      let warn = "";
      if (want && !error) {
        const [ww, wh] = want;
        if (Math.abs(w / h - ww / wh) > 0.03 * (ww / wh)) {
          warn = `This image is ${w} × ${h}, but the space is ${ww} × ${wh}. The edges will be cut off to fit. Best to resize it to ${ww} × ${wh} or ${ww * 2} × ${wh * 2}.`;
        } else if (w < ww) {
          warn = `This image is smaller than the space (${ww} × ${wh}), so it may look blurry.`;
        }
      }
      setPick({ url, w, h, bytes: f.size, error, warn });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (token !== latest.current) return;
      const bad = "This file is not an image the browser can open.";
      e.target.setCustomValidity(bad);
      e.target.reportValidity();
      setPick({ url: null, bytes: f.size, error: bad });
    };
    img.src = url;
  }

  const shown = pick?.url || current;
  return (
    <div className="sp-pick">
      <div className="sp-pick-head">
        <b>{label}</b>
        {hint && <span>{hint}</span>}
      </div>
      <div className="sp-pick-body">
        <div className="sp-pick-preview" style={want ? { aspectRatio: `${want[0]} / ${want[1]}`, maxWidth: Math.min(want[0], 360), minHeight: 0 } : undefined}>
          {shown ? <img src={shown} alt="" /> : <span>No image yet</span>}
        </div>
        <div className="sp-pick-side">
          <label className="btn btn-ghost sp-pick-btn">
            {shown ? "Choose a different image" : "Choose image"}
            <input ref={input} type="file" name={name} accept="image/jpeg,image/webp,image/png,image/gif"
              required={required} onChange={onChange} />
          </label>
          {pick && !pick.error && <span className="sp-ok">{pick.w} × {pick.h} · {kb(pick.bytes)}</span>}
          {pick?.error && <span className="sp-bad">{pick.error}</span>}
          {pick?.warn && <span className="sp-warn">{pick.warn}</span>}
          {!pick && current && <span className="sp-muted">This is the current image. Leave it to keep it.</span>}
        </div>
      </div>
    </div>
  );
}
