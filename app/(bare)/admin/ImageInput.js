"use client";
// A file input that refuses an image over the size limit before the form is
// sent, so a large photo gets a clear message instead of a failed upload.
export default function ImageInput({ max, ...props }) {
  return (
    <input
      type="file"
      accept="image/jpeg,image/webp,image/png,image/gif"
      {...props}
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.setCustomValidity(f && f.size > max
          ? `This image is ${Math.round(f.size / 1024)} KB. The limit is ${Math.round(max / 1024)} KB.`
          : "");
        e.target.reportValidity();
      }}
    />
  );
}
