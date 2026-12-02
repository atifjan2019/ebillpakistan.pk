"use client";
// A submit button that asks first, for actions that cannot be undone.
export default function ConfirmButton({ message, children, ...props }) {
  return (
    <button type="submit" {...props} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
