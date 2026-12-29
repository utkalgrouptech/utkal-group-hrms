// The page an employee sees after signing in: their duty, leave, attendance and
// salary slips. Made for a phone first.
import { useState } from "react";
import api from "../api/axios";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Logo from "../components/ui/Logo";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import Panel from "../components/ui/Panel";
import Pill from "../components/ui/Pill";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import useApi from "../hooks/useApi";
import { downloadFile } from "../utils/download";
import { errorMessage, formatDay, fullMonth, inr, plural, shortDay, todayStr, weekday } from "../utils/format";

const LEAVE_TYPES = { CASUAL: "Casual leave", SICK: "Sick leave", EARNED: "Earned leave", UNPAID: "Leave Without Pay" };
const LEAVE_STATUS = {
  PENDING: ["Waiting", "orange"],
  APPROVED: ["Approved", "green"],
  REJECTED: ["Rejected", "red"],
  CANCELLED: ["Cancelled", "gray"],
};
const ATTENDANCE = [
  ["PRESENT", "Present"],
  ["HALF_DAY", "Half days"],
  ["LEAVE", "Leave"],
  ["ABSENT", "Absent (not informed)"],
];
const muted = "text-[13px] text-ink-500 dark:text-ink-300";
const strong = "font-semibold text-ink-900 dark:text-white";
const dates = ({ startDate, endDate }) =>
  startDate === endDate ? formatDay(startDate) : `${shortDay(startDate)} to ${formatDay(endDate)}`;

function PasswordForm({ first, onDone }) {
  const { changePassword } = useAuth();
  const [form, setForm] = useState({ current: "", next: "", repeat: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    if (form.next !== form.repeat) {
      setError("The two new passwords are not the same.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      await changePassword(form.current, form.next);
      onDone?.();
    } catch (err) {
      setError(errorMessage(err, "Could not save the password. Please try again."));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormField label={first ? "Password you got from HR" : "Current password"} type="password" autoComplete="current-password" required value={form.current} onChange={set("current")} />
      <FormField label="Your new password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters. Do not use your employee ID." value={form.next} onChange={set("next")} />
      <FormField label="New password again" type="password" autoComplete="new-password" required minLength={8} value={form.repeat} onChange={set("repeat")} />
      <Notice>{error}</Notice>
      <button type="submit" className="btn-primary w-full !py-2.5" disabled={saving}>{saving ? "Saving..." : "Save password"}</button>
    </form>
  );
}

function AskLeave({ balance, siteHR, onClose, onDone }) {
  const [form, setForm] = useState({
    type: balance.available > 0 ? "CASUAL" : "UNPAID",
    startDate: todayStr(),
    endDate: todayStr(),
    halfDay: false,
    reason: "",
    contactPhone: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  // The last day follows the first one until it is chosen
  const setStart = ({ target: { value } }) =>
    setForm({ ...form, startDate: value, endDate: form.endDate < value || form.endDate === form.startDate ? value : form.endDate });

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/me/leaves", { ...form, endDate: form.halfDay ? form.startDate : form.endDate });
      onDone(data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not send. Please try again."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Ask for leave"
      subtitle={siteHR ? `Goes to ${siteHR}, your Site HR` : "Goes to HR"}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Close</button>
          <button type="submit" form="ask-leave" className="btn-primary" disabled={saving}>{saving ? "Sending..." : "Send request"}</button>
        </>
      }
    >
      <form id="ask-leave" onSubmit={submit} className="space-y-4">
        <FormField
          label="Type of leave"
          value={form.type}
          onChange={set("type")}
          hint={form.type === "UNPAID" ? "These days are not paid." : `Paid leave left: ${plural(balance.available, "day")}`}
        >
          {Object.entries(LEAVE_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </FormField>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <FormField label={form.halfDay ? "Date" : "First day"} type="date" required value={form.startDate} onChange={setStart} />
          {!form.halfDay && <FormField label="Last day" type="date" required min={form.startDate} value={form.endDate} onChange={set("endDate")} />}
        </div>
        <label className="flex min-h-10 items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
          <input type="checkbox" checked={form.halfDay} onChange={(event) => setForm({ ...form, halfDay: event.target.checked })} />
          Only half a day
        </label>
        <FormField label="Reason" rows={3} required maxLength={500} value={form.reason} onChange={set("reason")} />
        <FormField label="Phone while away (optional)" type="tel" maxLength={20} value={form.contactPhone} onChange={set("contactPhone")} />
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}

const dutyText = (day) => {
  if (day.leave) return ["On leave", ""];
  if (day.shift && !day.off) return [`${day.start} to ${day.end}`, [day.shift, day.mode, day.post].filter(Boolean).join(", ")];
  return day.off ? ["Weekly off", ""] : ["Not planned yet", ""];
};

function Home({ onSaved }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi("/me/home");
  const [asking, setAsking] = useState(false);
  const [withdraw, setWithdraw] = useState(null);
  const [allLeave, setAllLeave] = useState(false);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");

  if (error) return <Notice>{error}</Notice>;
  if (!data) return <p className={`py-10 text-center ${muted}`}>{loading ? "Loading..." : ""}</p>;

  const { week, balance, leaves, payslips, attendance } = data;
  const [today, ...rest] = week;
  const shown = allLeave ? leaves : leaves.slice(0, 4);

  const download = async (slip) => {
    try {
      setBusy(slip._id);
      setProblem("");
      await downloadFile(`/me/payslips/${slip._id}/pdf`, `Salary slip ${fullMonth(slip.month)}.pdf`);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy("");
    }
  };
  const confirmWithdraw = async () => {
    try {
      setBusy("withdraw");
      setProblem("");
      const { data: reply } = await api.patch(`/me/leaves/${withdraw._id}/cancel`);
      onSaved(reply.message);
    } catch (err) {
      setProblem(errorMessage(err, "Could not withdraw. Please try again."));
    } finally {
      setWithdraw(null);
      setBusy("");
      reload();
    }
  };
  const [todayDuty, todayDetail] = dutyText(today);

  return (
    <>
      <Notice>{problem}</Notice>

      <div className="grid grid-cols-2 gap-3">
        <section className="card p-4">
          <p className={muted}>Today, {shortDay(today.date)}</p>
          <p className="mt-1 font-display text-lg font-semibold leading-tight text-ink-900 dark:text-white">{todayDuty}</p>
          {todayDetail && <p className={`mt-0.5 ${muted}`}>{todayDetail}</p>}
        </section>
        <section className="card p-4">
          <p className={muted}>Paid leave left</p>
          <p className="mt-1 font-display text-lg font-semibold leading-tight text-ink-900 dark:text-white">{plural(Math.max(0, balance.available), "day")}</p>
          <p className={`mt-0.5 ${muted}`}>{plural(balance.taken, "day")} taken</p>
        </section>
      </div>

      <button type="button" className="btn-primary w-full !py-3 text-base" onClick={() => setAsking(true)}>
        <Icon name="calendar" size={18} /> Ask for leave
      </button>

      <Panel title="My leave" flush>
        <ul className="divide-y divide-ink-100 dark:divide-ink-800">
          {shown.map((leave) => {
            const [label, tone] = LEAVE_STATUS[leave.status];
            const note = leave.status === "CANCELLED" ? leave.cancelReason : leave.reviewRemarks;
            return (
              <li key={leave._id} className="px-5 py-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={strong}>{dates(leave)}</p>
                    <p className={muted}>{LEAVE_TYPES[leave.type]}, {leave.halfDay ? "half a day" : plural(leave.days, "day")}</p>
                  </div>
                  <Pill tone={tone}>{label}</Pill>
                </div>
                {note && <p className={`mt-1 break-words ${muted}`}>HR wrote: {note}</p>}
                {leave.status === "PENDING" && (
                  <button type="button" className="btn-ghost btn-small -ml-2.5 mt-1" onClick={() => setWithdraw(leave)}>Withdraw request</button>
                )}
              </li>
            );
          })}
          {!leaves.length && <li className={`px-5 pb-5 ${muted}`}>You have not asked for leave yet.</li>}
        </ul>
        {leaves.length > 4 && (
          <button type="button" className="btn-ghost m-3" onClick={() => setAllLeave(!allLeave)}>{allLeave ? "Show fewer" : `Show all ${leaves.length}`}</button>
        )}
      </Panel>

      <Panel title="My duty" subtitle="The next 6 days" flush>
        <ul className="divide-y divide-ink-100 dark:divide-ink-800">
          {rest.map((day) => {
            const [time, detail] = dutyText(day);
            return (
              <li key={day.date} className="flex items-baseline justify-between gap-4 px-5 py-2.5 text-sm">
                <span className={muted}>{weekday(day.date)}, {shortDay(day.date)}</span>
                <span className="text-right">
                  <span className={day.shift || day.off || day.leave ? strong : muted}>{time}</span>
                  {detail && <span className={`block ${muted}`}>{detail}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title="My attendance" subtitle={fullMonth(data.today.slice(0, 7))}>
        <dl className="grid grid-cols-4 gap-2 text-center">
          {ATTENDANCE.map(([key, label]) => (
            <div key={key}>
              <dd className="font-display text-xl font-semibold text-ink-900 dark:text-white">{attendance[key]}</dd>
              <dt className={muted}>{label}</dt>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="My salary slips" flush>
        <ul className="divide-y divide-ink-100 dark:divide-ink-800">
          {payslips.map((slip) => (
            <li key={slip._id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <div>
                <p className={strong}>{fullMonth(slip.month)}</p>
                <p className={muted}>{inr(slip.netPay)}{slip.status === "PAID" ? ", paid" : ", not paid yet"}</p>
              </div>
              <button type="button" className="btn-outline btn-small" disabled={busy === slip._id} aria-label={`Download the salary slip of ${fullMonth(slip.month)}`} onClick={() => download(slip)}>
                <Icon name="download" size={16} /> PDF
              </button>
            </li>
          ))}
          {!payslips.length && <li className={`px-5 pb-5 ${muted}`}>Your slips appear here after HQ finalizes the salary.</li>}
        </ul>
      </Panel>

      <p className={`px-1 text-center ${muted}`}>
        Something wrong here? Tell {user.siteHR ? `${user.siteHR}, your Site HR` : "HR"}.
      </p>

      {asking && (
        <AskLeave
          balance={{ ...balance, available: Math.max(0, balance.available) }}
          siteHR={user.siteHR}
          onClose={() => setAsking(false)}
          onDone={(message) => {
            setAsking(false);
            onSaved(message);
            reload();
          }}
        />
      )}
      <Modal
        open={!!withdraw}
        onClose={() => setWithdraw(null)}
        title="Withdraw this request?"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setWithdraw(null)}>Go back</button>
            <button type="button" className="btn-danger" disabled={busy === "withdraw"} onClick={confirmWithdraw}>Withdraw</button>
          </>
        }
      >
        {withdraw && <p className="text-sm text-ink-600 dark:text-ink-300">{LEAVE_TYPES[withdraw.type]}, {dates(withdraw)}. HR will not see it any more.</p>}
      </Modal>
    </>
  );
}

export default function MyPage() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState(false);
  const iconButton = "btn-ghost !px-2.5";

  return (
    <div className="min-h-screen bg-ink-50 pb-10 dark:bg-ink-950">
      <header className="border-b border-ink-100 bg-white dark:border-ink-800 dark:bg-ink-900">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo className="h-9 w-auto" />
          <div className="flex items-center">
            <button type="button" className={iconButton} aria-label={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggleTheme}>
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            <button type="button" className={iconButton} onClick={logout}><Icon name="logout" size={18} /> Sign out</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pt-4">
        <section className="rounded-2xl bg-brand-gradient p-5 text-white">
          <h1 className="font-display text-xl font-semibold">{user.name}</h1>
          <p className="mt-0.5 text-sm text-white/90">{user.employeeId}{user.designation && `, ${user.designation}`}</p>
          <p className="mt-2 text-[13px] text-white/80">{user.site}, {user.company}</p>
          <p className="text-[13px] text-white/80">Joined on {formatDay(user.joinedOn)}</p>
        </section>

        {user.mustChangePassword ? (
          <Panel title="Choose your own password" subtitle="Only you should know it. You need it each time you sign in.">
            <PasswordForm first />
          </Panel>
        ) : (
          <>
            <Notice type="success">{message}</Notice>
            <Home onSaved={setMessage} />
            <div className="text-center">
              <button type="button" className="btn-ghost" onClick={() => setPassword(true)}>Change password</button>
            </div>
          </>
        )}
      </main>

      <Modal open={password} onClose={() => setPassword(false)} title="Change password">
        <PasswordForm onDone={() => { setPassword(false); setMessage("Password changed. Other phones were signed out."); }} />
      </Modal>
    </div>
  );
}
