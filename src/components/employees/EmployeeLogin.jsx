import { useState } from "react";
import api from "../../api/axios";
import useApi from "../../hooks/useApi";
import useWhatsApp from "../../hooks/useWhatsApp";
import { errorMessage } from "../../utils/format";
import Icon from "../ui/Icon";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import Pill from "../ui/Pill";

const when = (value) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const date = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

// Gives one employee their own login, or a new password when they forgot it.
export default function EmployeeLogin({ employee, onClose }) {
  const { data, error } = useApi(`/employee-logins/${employee._id}`);
  const [saved, setSaved] = useState(null); // the login after a change here
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [closing, setClosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const whatsapp = useWhatsApp();
  const login = saved || data?.login;
  const name = employee.personalDetails?.name || "This employee";

  const run = async (send) => {
    try {
      setBusy(true);
      setProblem("");
      setCopied(false);
      const { data: reply } = await send();
      setSaved(reply.login);
      setPassword(reply.password || "");
      setClosing(false);
    } catch (err) {
      setProblem(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const give = () => run(() => api.post(`/employee-logins/${employee._id}`));
  const close = () => run(() => api.delete(`/employee-logins/${employee._id}`));
  const copy = async () => {
    await navigator.clipboard.writeText(`Employee ID: ${login.employeeId}\nTemporary password: ${password}`).catch(() => {});
    setCopied(true);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Employee login"
      subtitle={`${name} · ${employee.employeeId}`}
      footer={
        login &&
        (closing ? (
          <>
            <button type="button" className="btn-outline" onClick={() => setClosing(false)}>Go back</button>
            <button type="button" className="btn-danger" disabled={busy} onClick={close}>Close login</button>
          </>
        ) : password ? (
          <>
            <button type="button" className="btn-outline" onClick={onClose}>Done</button>
            <button type="button" className="btn-good" disabled={whatsapp.busy} onClick={() => whatsapp.send({ type: "LOGIN", employee: employee._id, password })}>
              <Icon name="chat" size={16} /> Send on WhatsApp
            </button>
          </>
        ) : (
          <>
            {login.on && (
              <button type="button" className="btn-outline mr-auto !text-red-600 dark:!text-red-400" onClick={() => setClosing(true)}>
                Close login
              </button>
            )}
            <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={give}>
              {login.on ? "New password" : "Give login"}
            </button>
          </>
        ))
      }
    >
      <div className="space-y-4 text-sm text-ink-600 dark:text-ink-300">
        <Notice>{error || problem}</Notice>
        {!login && !error && <p>Loading...</p>}

        {login && closing && <p>{name} is signed out at once and cannot sign in until you give a login again.</p>}

        {login && !closing && password && (
          <>
            <Notice type="success">The login is ready. This password is shown only now.</Notice>
            <dl className="grid gap-3 rounded-xl border border-ink-200 p-4 dark:border-ink-700 sm:grid-cols-2">
              <div>
                <dt className="text-xs">Employee ID</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold text-ink-900 dark:text-white">{login.employeeId}</dd>
              </div>
              <div>
                <dt className="text-xs">Temporary password</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-ink-900 dark:text-white">{password}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>It works until {date(login.temporaryUntil)}. They choose their own password at the first sign-in.</p>
              <button type="button" className="btn-outline btn-small" onClick={copy}>
                <Icon name={copied ? "tick" : "copy"} size={16} /> {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </>
        )}

        {login && !closing && !password && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={login.on ? (login.temporary ? "orange" : "green") : "gray"}>
                {login.on ? (login.temporary ? "Not used yet" : "In use") : login.givenAt ? "Closed" : "No login yet"}
              </Pill>
              {login.on && (
                <span>
                  {login.lastLoginAt ? `Last signed in ${when(login.lastLoginAt)}` : `Given on ${date(login.givenAt)}${login.givenBy ? ` by ${login.givenBy}` : ""}`}
                </span>
              )}
            </div>
            {login.on ? (
              <p>Forgot the password? Make a new one. The old one stops working at once.</p>
            ) : (
              <>
                <p>With a login, {name} can use the HRMS on a phone and see only:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>their own duty, attendance, leave left and salary slips</li>
                  <li>a form to ask for leave, which comes to the Site HR</li>
                </ul>
              </>
            )}
          </>
        )}
      </div>
      {whatsapp.dialog}
    </Modal>
  );
}
