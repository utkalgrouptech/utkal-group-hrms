import { useTheme } from "../../context/ThemeContext";
import { Legend } from "./chartTheme";

// Darker is higher on white, lighter is higher on the dark background. Orange
// marks the days that need a look.
const LIGHT = ["#FEE3CB", "#DFE2FF", "#A5ACFF", "#6A70E3", "#3D43D6"];
const DARK = ["#8A4514", "#2A2F66", "#454BA8", "#6A70E3", "#A5ACFF"];
const STEPS = [[95, "95% or more"], [90, "90 to 94%"], [85, "85 to 89%"], [75, "75 to 84%"], [0, "Below 75%"]];

/**
 * Attendance of several rows over the same days.
 * @param columns  [{ key, label, title }]
 * @param rows     [{ key, name, values: { [column key]: rate or null } }]
 */
export default function Heatmap({ columns, rows, noneLabel = "No work or not marked" }) {
  const fills = useTheme().theme === "dark" ? DARK : LIGHT;
  const colorOf = (rate) => fills[4 - STEPS.findIndex(([from]) => rate >= from)];

  return (
    <>
      <div className="overflow-x-auto pb-1">
        <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-[3px] text-xs">
          <thead>
            <tr>
              <th className="w-44" scope="col"><span className="sr-only">Site</span></th>
              {columns.map((column) => (
                <th key={column.key} scope="col" className="pb-1 text-center font-medium text-ink-500 dark:text-ink-300">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="truncate pr-3 text-left text-[13px] font-normal text-ink-600 dark:text-ink-200" title={row.name}>
                  {row.name}
                </th>
                {columns.map((column) => {
                  const rate = row.values[column.key];
                  const known = rate !== null && rate !== undefined;
                  const text = `${row.name}, ${column.title}: ${known ? `${rate}%` : noneLabel.toLowerCase()}`;
                  return (
                    <td key={column.key} className="p-0">
                      <span
                        title={text}
                        role="img"
                        aria-label={text}
                        className={`block h-7 rounded ${known ? "" : "border border-dashed border-ink-200 dark:border-ink-700"}`}
                        style={known ? { background: colorOf(rate) } : undefined}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Legend className="mt-3" items={[...STEPS.map(([, name], index) => [name, fills[4 - index]]), [noneLabel, null]]} />
    </>
  );
}
