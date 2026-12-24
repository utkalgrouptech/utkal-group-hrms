import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import Notice from "./ui/Notice";
import { errorMessage } from "../utils/format";

const EMPTY = { currentPassword: "", newPassword: "", repeat: "" };
const FIELDS = [
  ["currentPassword", "Current password", "current-password"],
  ["newPassword", "New password", "new-password"],
  ["repeat", "New password again", "new-password"],
];

export default function ChangePassword() {
  const { changePassword } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  const submit = async (event) => {
    event.preventDefault();

    if (form.newPassword !== form.repeat) {
      setMessage({ type: "error", text: "The two new passwords are not the same." });
      return;
    }

    try {
      setSaving(true);
      setMessage(null);
      await changePassword(form.currentPassword, form.newPassword);
      setForm(EMPTY);
      setMessage({
        type: "success",
        text: "Password changed. Other devices signed in to this account were signed out.",
      });
    } catch (error) {
      setMessage({
        type: "error",
        text: errorMessage(error, "Could not change the password. Please try again."),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mt-6 space-y-4 border-t border-ink-100 pt-5 dark:border-ink-800"
    >
      <h4 className="text-sm font-medium text-ink-800 dark:text-ink-100">Change password</h4>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {FIELDS.map(([key, label, autoComplete]) => (
          <div key={key}>
            <label className="label" htmlFor={`password-${key}`}>{label}</label>
            <input
              id={`password-${key}`}
              type="password"
              className="input"
              required
              minLength={key === "currentPassword" ? undefined : 8}
              autoComplete={autoComplete}
              value={form[key]}
              onChange={(event) => setForm({ ...form, [key]: event.target.value })}
            />
          </div>
        ))}
      </div>
      {message && <Notice type={message.type}>{message.text}</Notice>}
      <button className="btn-primary" type="submit" disabled={saving}>
        {saving ? "Saving..." : "Change password"}
      </button>
    </form>
  );
}
