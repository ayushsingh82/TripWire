/** The Tripwire mark: two posts and a wire with a trip dot. Sized in em, follows the text next to it. */
export function TripwireMark({ size = "1.55em" }: { size?: string }) {
  return (
    <svg viewBox="0 0 60 60" aria-hidden style={{ height: size, width: size, flex: "none", display: "block" }}>
      <g fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 8v44M50 8v44" stroke="#0D0D0C" />
        <path d="M10 34h40" stroke="#294634" />
      </g>
      <circle cx="30" cy="34" r="6.5" fill="#c4fa4f" stroke="#0D0D0C" strokeWidth="3" />
    </svg>
  );
}
