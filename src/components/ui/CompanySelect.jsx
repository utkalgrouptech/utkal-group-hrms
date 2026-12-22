import { COMPANIES } from "../../data/companies";

export default function CompanySelect({ value, onChange }) {
  return (
    <select
      className="input max-w-[260px]"
      aria-label="Company"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All companies</option>
      {COMPANIES.map((company) => (
        <option key={company.code} value={company.code}>
          {company.name}
        </option>
      ))}
    </select>
  );
}
