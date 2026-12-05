/** The Tripwire mark: two posts and a wire with a trip dot. Sized in em, follows the text next to it.
 *  tone="light" is for dark backgrounds (sidebar, footer bars). */
export function TripwireMark({ size = "1.55em", tone = "dark" }: { size?: string; tone?: "dark" | "light" }) {
  const post = tone === "light" ? "#F2F5EF" : "#0D0D0C";
  const wire = tone === "light" ? "#C4FA4F" : "#294634";
  return (
    <svg viewBox="0 0 60 60" aria-hidden style={{ height: size, width: size, flex: "none", display: "block" }}>
      <g fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 8v44M50 8v44" stroke={post} />
        <path d="M10 34h40" stroke={wire} />
      </g>
      <circle cx="30" cy="34" r="6.5" fill="#c4fa4f" stroke={tone === "light" ? "#141615" : "#0D0D0C"} strokeWidth="3" />
    </svg>
  );
}
