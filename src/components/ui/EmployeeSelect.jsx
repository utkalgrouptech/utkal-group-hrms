import useApi from "../../hooks/useApi";

// Approved, active employees the signed-in admin may work with.
export default function EmployeeSelect({ id, value, onChange }) {
  const { data, loading, error } = useApi("/employees/attendance-roster");
  const employees = data?.employees || [];

  return (
    <>
      <select
        id={id}
        className="input"
        required
        value={value}
        onChange={(e) => onChange(e.target.value, employees.find(({ _id }) => _id === e.target.value))}
      >
        <option value="">{loading ? "Loading employees..." : "Select employee"}</option>
        {employees.map((employee) => (
          <option key={employee._id} value={employee._id}>
            {employee.personalDetails?.name || "Unnamed"} ({employee.employeeId})
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
      {data && employees.length === 0 && (
        <p className="mt-1 text-xs text-ink-400">No approved employees yet.</p>
      )}
    </>
  );
}
