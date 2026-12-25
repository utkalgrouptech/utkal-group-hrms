import { useChartColors } from "./chartTheme";

// The shape of the last few values, without a scale. Used on number cards.
export default function Sparkline({ values }) {
  const colors = useChartColors();
  const known = values.filter((value) => value !== null && value !== undefined);
  if (known.length < 2) return null;

  const low = Math.min(...known);
  const range = Math.max(...known) - low || 1;
  const points = known
    .map((value, index) => `${(index * 100) / (known.length - 1)},${28 - ((value - low) / range) * 24}`)
    .join(" ");

  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" className="h-8 w-[72px] shrink-0">
      <polyline points={points} fill="none" stroke={colors.first} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
