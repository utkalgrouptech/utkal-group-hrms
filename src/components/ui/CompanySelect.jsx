import { COMPANIES } from "../../data/companies";
import FormField from "./FormField";

export default function CompanySelect({ value, onChange }) {
  return (
    <FormField label="Company" className="w-[210px] max-w-full" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All companies</option>
      {COMPANIES.map((company) => (
        <option key={company.code} value={company.code}>{company.name}</option>
      ))}
    </FormField>
  );
}
