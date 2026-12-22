// The orange and green leaf printed on every page of the company brochure.
// Pass `mono` for a single-colour version that takes the text colour.
export default function Leaf({ className = "", mono = false }) {
  return (
    <svg viewBox="0 0 500 566" className={className} aria-hidden="true">
      <path
        fill={mono ? "currentColor" : "#F57D20"}
        d="M6 380C45 240 75 150 200 108C290 80 370 58 485 10Q497 8 495 22C470 75 455 115 420 142C370 178 270 188 180 212C90 240 50 300 6 380Z"
      />
      <path
        fill={mono ? "currentColor" : "#4CAF3F"}
        d="M15 560C5 430 20 290 200 268C270 262 320 258 378 234Q392 230 390 246C370 290 350 325 322 345C280 365 200 345 120 375C50 400 25 450 15 560Z"
      />
    </svg>
  );
}
