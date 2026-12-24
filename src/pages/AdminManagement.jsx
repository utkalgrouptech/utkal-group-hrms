
import { useEffect, useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import Modal from "../components/ui/Modal";
import api from "../api/axios";
import { useAuth, ROLES } from "../context/AuthContext";

import { COMPANIES, companyName } from "../data/companies";

const EMPTY_EDIT = {
  name: "",
  email: "",
  password: "",
  assignedCompany: "",
  assignedSite: "",
};

export default function AdminManagement() {
  const { user } = useAuth();

  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Edit account states
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");
  const [editSuccess, setEditSuccess] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [togglingId, setTogglingId] = useState("");
  const [listMessage, setListMessage] = useState(null); // { type, text }

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "HR",
    assignedCompany: "",
    assignedSite: "",
  });

  const loadAdmins = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admins");
      setAdmins(response.data.admins || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load accounts."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "role"
        ? { assignedCompany: "", assignedSite: "" }
        : {}),
    }));

    setError("");
    setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (
      form.role === "HR" &&
      (!form.assignedCompany || !form.assignedSite.trim())
    ) {
      setError("Please select a company and enter the assigned site.");
      return;
    }

    try {
      setSubmitting(true);

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        ...(form.role === "HR"
          ? {
              assignedCompany: form.assignedCompany,
              assignedSite: form.assignedSite.trim(),
            }
          : {}),
      };

      const response = await api.post("/admins", payload);

      setSuccess(response.data.message || "Account created successfully.");

      setForm({
        name: "",
        email: "",
        password: "",
        role: "HR",
        assignedCompany: "",
        assignedSite: "",
      });

      await loadAdmins();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to create account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Open Edit Popup
  const handleEditClick = (admin) => {
    setEditingAdmin(admin);
    setEditForm({
      name: admin.name || "",
      email: admin.email || "",
      password: "",
      assignedCompany: admin.assignedCompany || "",
      assignedSite: admin.assignedSite || "",
    });
    setEditError("");
    setEditSuccess("");
    setShowEditPassword(false);
  };

  // Close Edit Popup
  const closeEditModal = () => {
    if (editSubmitting) return;

    setEditingAdmin(null);
    setEditForm(EMPTY_EDIT);
    setEditError("");
    setEditSuccess("");
  };

  // Save edited account
  const handleEditSubmit = async (e) => {
    e.preventDefault();

    setEditError("");
    setEditSuccess("");

    if (!editForm.name.trim()) {
      setEditError("Please enter the account holder's name.");
      return;
    }

    if (
      editForm.password &&
      editForm.password.length < 8
    ) {
      setEditError("New password must contain at least 8 characters.");
      return;
    }

    try {
      setEditSubmitting(true);

      const payload = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        ...(editingAdmin.role === "HR" && {
          assignedCompany: editForm.assignedCompany,
          assignedSite: editForm.assignedSite.trim(),
        }),
      };

      // Send password only when entered
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }

      const response = await api.patch(
        `/admins/${editingAdmin._id}`,
        payload
      );

      setEditSuccess(
        response.data.message || "Account updated successfully."
      );

      await loadAdmins();

      setTimeout(() => {
        setEditingAdmin(null);
        setEditForm(EMPTY_EDIT);
        setEditSuccess("");
      }, 800);
    } catch (err) {
      setEditError(
        err.response?.data?.message || "Unable to update account."
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  const toggleAccount = async (admin) => {
    const confirmed = window.confirm(
      admin.isActive
        ? `Disable the account of ${admin.name}? They are signed out at once and cannot sign in until it is enabled again.`
        : `Enable the account of ${admin.name}? They can sign in again with their password.`
    );
    if (!confirmed) return;

    try {
      setTogglingId(admin._id);
      setListMessage(null);
      await api.patch(`/admins/${admin._id}`, { isActive: !admin.isActive });
      await loadAdmins();
      setListMessage({
        type: "success",
        text: `${admin.name}'s account is ${admin.isActive ? "disabled" : "enabled"}.`,
      });
    } catch (err) {
      setListMessage({
        type: "error",
        text: err.response?.data?.message || "Unable to change the account.",
      });
    } finally {
      setTogglingId("");
    }
  };

  // Offered while typing, so the same site is not spelled two ways. Site HR
  // sees only employees whose site is spelled exactly the same.
  const knownSites = (company) =>
    [
      ...new Set(
        admins
          .filter((admin) => admin.assignedSite && (!company || admin.assignedCompany === company))
          .map((admin) => admin.assignedSite)
      ),
    ].sort();

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <PageHeader
        title="Admin Management"
        subtitle="Create and manage Headquarter Admin and Site HR accounts."
      />

      {/* Create Account */}
      <section className="card p-6">
        <div className="mb-5">
          <h2 className="card-title">
            Create New Account
          </h2>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
            {isSuperAdmin
              ? "You can create Headquarter Admin and Site HR accounts."
              : "You can create Site HR accounts for assigned companies."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="label">Full Name *</label>
              <input
                className="input"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter full name"
                required
              />
            </div>

            <div>
              <label className="label">Email Address *</label>
              <input
                className="input"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="Enter email address"
                required
              />
            </div>

            <div>
              <label className="label">Password *</label>
              <div className="relative">
                <input
                  className="input pr-12"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-3 flex items-center text-ink-400 hover:text-brand-600 dark:hover:text-brand-400"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <label className="label">Account Role *</label>
              <select
                className="input"
                name="role"
                value={form.role}
                onChange={handleChange}
                required
              >
                <option value="HR">Site HR</option>
                {isSuperAdmin && (
                  <option value="ADMIN">Headquarter HR (ADMIN)</option>
                )}
              </select>
            </div>

            {form.role === "HR" && (
              <>
                <div>
                  <label className="label">Assigned Company *</label>
                  <select
                    className="input"
                    name="assignedCompany"
                    value={form.assignedCompany}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select company</option>
                    {COMPANIES.map((company) => (
                      <option key={company.code} value={company.code}>
                        {company.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">Assigned Site *</label>
                  <input
                    className="input"
                    name="assignedSite"
                    value={form.assignedSite}
                    onChange={handleChange}
                    placeholder="e.g. Jayraj"
                    list="new-account-sites"
                    required
                  />
                  <datalist id="new-account-sites">
                    {knownSites(form.assignedCompany).map((site) => (
                      <option key={site} value={site} />
                    ))}
                  </datalist>
                </div>
              </>
            )}
          </div>

          <Notice>{error}</Notice>

          <Notice type="success">{success}</Notice>

          <div className="flex justify-end">
            <button
              type="submit"
              className="btn-primary"
              disabled={submitting}
            >
              {submitting ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      </section>

      {/* Account List */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 p-5 dark:border-ink-800">
          <div>
            <h2 className="card-title">
              Existing Accounts
            </h2>
            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
              {admins.length} account(s) found
            </p>
          </div>

          <button
            type="button"
            onClick={loadAdmins}
            className="btn-outline"
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {listMessage && (
          <div className="p-5 pb-0">
            <Notice type={listMessage.type}>{listMessage.text}</Notice>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-ink-500">
            Loading accounts...
          </div>
        ) : admins.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-500">
            No accounts found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Company / Site</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                {admins.map((admin) => (
                  <tr key={admin._id}>
                    <td className="px-5 py-4 text-sm font-medium text-ink-900 dark:text-white">
                      {admin.name}
                    </td>

                    <td className="px-5 py-4 text-sm text-ink-500 dark:text-ink-300">
                      {admin.email}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                        {admin.role === "ADMIN" ? "HQ Admin" : "Site HR"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink-500 dark:text-ink-300">
                      {admin.role === "HR"
                        ? `${companyName(admin.assignedCompany)} / ${admin.assignedSite || "-"}`
                        : "Headquarter"}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          admin.isActive
                            ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300"
                            : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                        }`}
                      >
                        {admin.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleEditClick(admin)}
                        className="btn-outline !px-3 !py-1.5 !text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAccount(admin)}
                        disabled={togglingId === admin._id}
                        aria-label={`${admin.isActive ? "Disable" : "Enable"} the account of ${admin.name}`}
                        className={`btn-ghost ml-2 !px-3 !py-1.5 !text-xs disabled:opacity-50 ${
                          admin.isActive
                            ? "!text-red-600 dark:!text-red-400"
                            : "!text-green-700 dark:!text-green-400"
                        }`}
                      >
                        {admin.isActive ? "Disable" : "Enable"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Account Popup */}
      {editingAdmin && (
        <Modal
          open
          onClose={closeEditModal}
          title="Edit Account"
          subtitle="Update account details or reset the password."
        >
            <div className="mb-5 rounded-lg bg-ink-50 p-3 dark:bg-ink-800">
              <p className="text-xs text-ink-500 dark:text-ink-400">
                Account email
              </p>
              <p className="mt-1 text-sm font-medium text-ink-900 dark:text-white">
                {editingAdmin.email}
              </p>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                {editingAdmin.role === "ADMIN"
                  ? "Headquarter HR"
                  : `${companyName(editingAdmin.assignedCompany)} / ${editingAdmin.assignedSite || ""}`}
              </p>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="label">Full Name *</label>
                <input
                  className="input"
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  placeholder="Enter full name"
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-email">Email Address *</label>
                <input
                  id="edit-email"
                  className="input"
                  type="email"
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  required
                />
              </div>

              {editingAdmin.role === "HR" && (
                <>
                  <div>
                    <label className="label" htmlFor="edit-company">Assigned Company *</label>
                    <select
                      id="edit-company"
                      className="input"
                      value={editForm.assignedCompany}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, assignedCompany: e.target.value }))
                      }
                      required
                    >
                      <option value="">Select company</option>
                      {COMPANIES.map((company) => (
                        <option key={company.code} value={company.code}>
                          {company.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label" htmlFor="edit-site">Assigned Site *</label>
                    <input
                      id="edit-site"
                      className="input"
                      value={editForm.assignedSite}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, assignedSite: e.target.value }))
                      }
                      list="edit-account-sites"
                      required
                    />
                    <datalist id="edit-account-sites">
                      {knownSites(editForm.assignedCompany).map((site) => (
                        <option key={site} value={site} />
                      ))}
                    </datalist>
                    <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                      Moving the account changes which employees they see. The
                      employees stay at their own site.
                    </p>
                  </div>
                </>
              )}

              <div>
                <label className="label">New Password</label>
                <div className="relative">
                  <input
                    className="input pr-16"
                    type={showEditPassword ? "text" : "password"}
                    value={editForm.password}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        password: e.target.value,
                      }))
                    }
                    placeholder="Leave blank to keep current password"
                    minLength={8}
                    autoComplete="new-password"
                  />

                  <button
                    type="button"
                    onClick={() => setShowEditPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-3 text-xs font-medium text-brand-600 dark:text-brand-400"
                  >
                    {showEditPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                  Enter at least 8 characters to reset the password. This signs
                  them out everywhere.
                </p>
              </div>

              <Notice>{editError}</Notice>

              <Notice type="success">{editSuccess}</Notice>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={editSubmitting}
                  className="btn-outline"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="btn-primary"
                >
                  {editSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
