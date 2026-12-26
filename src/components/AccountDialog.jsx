import { useState } from "react";
import api from "../api/axios";
import { COMPANIES } from "../data/companies";
import { errorMessage } from "../utils/format";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

/**
 * Creates a login, or changes one.
 * @param account   what to start from; with an _id it is changed
 * @param sites     [{ company, clientSite }], offered while typing. Site HR sees
 *                  only employees whose site is spelled exactly the same.
 * @param canAddHQ  only a Super Admin creates HQ and Accounts logins
 */
export default function AccountDialog({ account, sites, canAddHQ, onClose, onDone }) {
  const editing = Boolean(account._id);
  const [form, setForm] = useState({
    name: account.name || "",
    email: account.email || "",
    password: "",
    role: account.role || "HR",
    assignedCompany: account.assignedCompany || "",
    assignedSite: account.assignedSite || "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const isHR = form.role === "HR";

  const known = [
    ...new Set(sites.filter((site) => !form.assignedCompany || site.company === form.assignedCompany).map((site) => site.clientSite)),
  ].sort();
  const site = form.assignedSite.trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || (isHR && !site)) return setError("Please fill in the name and the site.");
    const values = {
      name: form.name.trim(),
      email: form.email.trim(),
      ...(form.password && { password: form.password }),
      ...(isHR && { assignedCompany: form.assignedCompany, assignedSite: site }),
    };
    try {
      setSaving(true);
      setError("");
      const { data } = editing
        ? await api.patch(`/admins/${account._id}`, values)
        : await api.post("/admins", { ...values, role: form.role });
      await onDone(data.message || "Saved.");
    } catch (err) {
      setError(errorMessage(err, "Could not save the login."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={saving ? () => {} : onClose}
      title={editing ? "Edit login" : "Create login"}
      subtitle={editing ? account.email : "They sign in with this email and password."}
      footer={
        <>
          <button type="button" className="btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" form="account-dialog" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : editing ? "Save changes" : "Create login"}
          </button>
        </>
      }
    >
      <form id="account-dialog" onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" required value={form.name} onChange={set("name")} />
          <FormField label="Email" type="email" required value={form.email} onChange={set("email")} />
          {!editing && (
            <FormField label="Role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value, assignedCompany: "", assignedSite: "" })}>
              <option value="HR">Site HR</option>
              {canAddHQ && <option value="ADMIN">HQ Admin</option>}
              {canAddHQ && <option value="ACCOUNTS">Accounts</option>}
            </FormField>
          )}
          <div className="relative">
            <FormField
              label={editing ? "New password" : "Password"}
              type={showPassword ? "text" : "password"}
              required={!editing}
              minLength={8}
              autoComplete="new-password"
              hint={editing ? "Leave empty to keep the current one. A new one signs them out everywhere." : "At least 8 characters"}
              value={form.password}
              onChange={set("password")}
            />
            <button type="button" className="absolute right-0 top-0 text-xs font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? "Hide" : "Show"} password
            </button>
          </div>
          {isHR && (
            <>
              <FormField label="Company" required value={form.assignedCompany} onChange={set("assignedCompany")}>
                <option value="">Choose company</option>
                {COMPANIES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
              </FormField>
              <div>
                <FormField label="Site" required list="account-sites" value={form.assignedSite} onChange={set("assignedSite")} hint={editing ? "Moving the login changes which employees they see. The employees stay at their own site." : undefined} />
                <datalist id="account-sites">{known.map((name) => <option key={name} value={name} />)}</datalist>
              </div>
            </>
          )}
        </div>
        {form.role === "ACCOUNTS" && (
          <p className="text-sm text-ink-600 dark:text-ink-300">
            Accounts sees whom to pay, payslips, bank, PF and ESI details, overtime and deductions of every company, and can
            mark payments as paid. Accounts cannot open employee files or change salaries or bank details.
          </p>
        )}
        {isHR && site && form.assignedCompany && !known.includes(site) && (
          <Notice type="warning">No employee or login of this company uses this site name yet. Check the spelling.</Notice>
        )}
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}
