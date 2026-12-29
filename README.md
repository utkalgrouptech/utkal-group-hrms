# Utkal Group HRMS

HR management system for Utkal Group: employee joining applications, document
verification, approvals, joining-kit PDFs, duty schedule, attendance (by hand or
from a face or fingerprint machine), leave, overtime, fines and deductions,
tasks, payroll, transfers, and exits with final settlement.

Live site: https://hrms.utkalgroup.in

| Part | Technology | Folder | Local address |
|---|---|---|---|
| Web app | React, Vite, Tailwind CSS | `src/` | http://localhost:5173 |
| API | Node.js, Express, Mongoose | `server/` | http://localhost:5000 |
| Database | MongoDB | – | `localhost:27017` |

## Run it locally

You need Node.js and a MongoDB server.

1. Install packages: run `npm install` here, then again inside `server/`.
2. Create `server/.env`:

   ```
   PORT=5000
   CLIENT_URL=http://localhost:5173
   MONGODB_URI=mongodb://127.0.0.1:27017/utkal_hrms
   JWT_SECRET=<long random string>
   ```

3. Start MongoDB, then run `npm run dev` inside `server/` and `npm run dev` here.

On Windows, `start-local.cmd` starts all three. It expects MongoDB in
`%USERPROFILE%\mongodb`.

### First-time setup

- **Super Admin:** send `name`, `email` and `password` to
  `POST /api/auth/register`. This works only while no accounts exist.
- **Employee IDs:** formats for every company are created when the server starts.
  Change them under Settings.

### Test records

With the app running, `npm run test-data:add` inside `server/` creates sample
employees, duties, attendance, leave, overtime, deductions, tasks and payslips for
every company, plus one Site HR login each. `npm run test-data:remove` deletes only those records. It works
only with a database on this computer, and reads the logins it needs from
`server/.env` (see the top of `server/scripts/test-data.mjs`).

To test with **the same data as everyone else**, set `MONGODB_URI`,
`DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD` and `TEST_HR_PASSWORD` in `server/.env`
and run `npm run test-data:load` inside `server/` on an empty database. The
Super Admin gets the first password; `test.admin@utkalgroup.in` and every
`test.hr…` login get the second. After changing the test records,
`npm run test-data:save` updates the shared copy (`server/scripts/test-data.json`).
The people in it are invented; never add real employees to it.

## Roles

| Role | Access |
|---|---|
| Super Admin | All sites. Creates HQ Admin and Site HR accounts. Can approve with missing documents if a reason is given. |
| HQ Admin | All sites. Verifies and approves employees, and creates Site HR accounts. |
| Site HR | Only employees at the assigned company and site. Decides the leave these employees ask for in their own login. |
| Accounts | All sites, but only what is needed to pay: whom to pay with bank details, finalized payslips, bank, PF and ESI sheets, approved overtime and deductions. Can mark payments as paid. Cannot change amounts or bank details, or open employee files. |
| Employee | Only their own page: duty of the week, attendance of the month, leave, and finalized salary slips. Can ask for leave. |

Accounts logins are made in Admin Management. What they may use is listed in
`server/src/middleware/accountsAccess.js`; everything else is refused.

Employees sign in on the same page with their employee ID. Site HR or HQ gives
the login under **All Employees > More > Employee login**: a temporary password,
shown once and sent on WhatsApp, that works for 7 days and must be changed at the
first sign-in. The same place makes a new password for someone who forgot theirs,
and closes the login. A login also stops when the employee turns inactive. These
logins are kept apart from the others (`models/EmployeeLogin.js`,
`middleware/employeeAuth.js`) and open only `/api/me`, which never takes an
employee ID from the browser.

Super Admin, HQ Admin and Site HR can edit an employee while the application is a draft or needs
correction. Only Site HR can submit it. After approval only HQ can change
details, transfer the employee or record an exit. The joining
kit checklist is filled in only by HQ Admin or Super Admin, in Document
Verification.

### Employee photo

The joining form takes the employee's photo with the computer's camera. It
starts by itself, switches to a USB webcam when one is plugged in, and lets the
user choose between cameras or upload a photo file. Browsers allow the camera
only on `https` or `localhost`.

### Employee signature

The employee signs on the joining form with a finger, pen, mouse or USB pen
tablet, or HR uploads a picture of the signature. It is saved as the "Employee
Signature" document and printed on the joining kit. A new signature replaces
the last one until HQ verifies it.

A new copy of any document replaces the last one until HQ reviews it, and Site
HR can remove a wrong upload or delete a draft.

### Before an application can be submitted

Besides the required documents, the form needs the date of birth, date of
joining, designation and present phone number. The employee must be at least 18
on the joining date, and must not already be registered (same ID document
number, or same name, date of birth and parent or spouse). The rules are in
`server/src/services/applicationCheck.js`.

HQ rejects single documents while checking, then sends the whole application
back once with **Send Back for Correction**. A rejected application can be
reopened the same way.

### Accounts and login

HQ can disable an account, move a Site HR to another site or change the email in
Admin Management. Disabling an account or changing its password signs it out
everywhere. Everyone can change their own password in Settings. After 5 wrong
passwords the login is blocked for 15 minutes for that account and address.

### Attendance and leave

Attendance cannot be marked for a future date or before the joining date. A
check-out earlier than the check-in means a night shift that ended the next day.
Corrections need a reason and keep the old values. Approved leave is filled in
on the Attendance page, but HR still has to submit it. Once a payslip is
finalized, attendance and leave for that month are locked until HQ reopens it.

HQ adds holidays under Settings > Holidays, for all companies or some. On a
holiday the Attendance page fills in a weekly off (WO), a paid day, and HR changes the people
who worked.

Every employee earns 1 paid leave day a month, starting with the joining month.
Earned, sick and casual leave share it, and unused days carry forward until
December. HQ changes this, and the usual weekly off day, under Settings >
Company policy. Paid leave over the balance is refused; it can be requested, or
approved, as Leave Without Pay.

The letters are P present, A absent (not informed), H half day, L on leave and WO
weekly off. Sunday is the weekly off until HQ changes it. A half day also has a
type: **LP** (loss of pay) or **PL** (paid leave for the other half). Marking PL
makes a half-day leave request from the balance: approved at once when HQ marks
it, waiting for HQ when Site HR does. If that leave is rejected or cancelled, the
half day turns into LP.

A leave request can be for half a day, with a document, a phone number and the
person who covers the work. The signed leave form is a PDF.

Leave that an employee asks for in their own login goes to the Site HR of their
site, who approves or rejects it. HQ sees it too and can decide it. Leave that
Site HR enters, and leave from a site without a Site HR, waits for HQ.

### Duty schedule

HR plans each person's shift, work mode (on-site, remote or hybrid), duty place
and weekly offs, for one day or for many
people and days at once, and can copy the week before. The week prints as a PDF
roster. Shift times are set by HQ under **Shift times**. Days with approved leave
are skipped, and a planned weekly off is filled in on the Attendance page.

### Tasks and teams

A task has a start and an end date, and up to 10 attachments: KPIs, notes, images,
flow charts and other files (pictures, PDF, Office, CSV or text, 5 MB each). They
are kept in `server/uploads/tasks`. **Delegate** hands a task to someone else with
their own end date, and the task lists who had it before. The **Team** tab shows
who reports to whom; the team of a person comes first when their task is
delegated. Site HR sets this for their own site, HQ for everyone.

### Overtime

The Overtime page finds days in attendance that were longer than the planned
duty, or than the normal day where no duty was planned. Site HR sends them to HQ,
and HQ approves. Approved hours are paid with that month's payslip. The overtime
sheet is a PDF to sign, or Excel by person or by day. The rules (normal hours,
twice the normal hourly pay, from how many minutes) are under Settings > Company
policy.

### Fines and deductions

Fines, advances, uniforms, damage and other amounts are taken from the payslip by
themselves, in one or more months. Site HR asks, HQ approves. A fine needs a
confirmation that the employee was heard, and the page warns when it is above 3%
of the monthly pay. All deductions together stop at half of the earnings; the rest
waits for the next payslip.

### WhatsApp messages

The WhatsApp button on a payslip, a leave decision, a duty week or a new
employee login opens WhatsApp
with the message already written. The user presses Send there, from their own
WhatsApp, so no paid service is needed. WhatsApp does not let a web page attach a
file, so the salary slip is a private link to the PDF that works for 30 days.
**Send PDF file** in the payslip gives the file itself: phones open the share
list, computers download it to drag into the chat. The HRMS knows that WhatsApp
was opened, not whether the message was sent.

### Face and fingerprint machines

A machine that supports ADMS (also called Cloud Server or push) sends its punches
to `/iclock` on the API. The first punch of a day is the check-in and the last one
the check-out. Machines are added under **Punch Machines**, which also shows how to
connect one, lists numbers nobody knows, and reads the file a machine saves on a
USB stick. Attendance corrected by hand is not changed by a punch.

Faces and fingerprints stay in the machine. The HRMS keeps the number, the time
and the way of punching. This has been tested with simulated punches, not yet with
a real machine. The live site does not pass `/iclock` to the API yet.

### Changes after approval

- **Edit** corrects personal details, addresses and ID numbers.
- **Transfer** moves an employee to another company, site or designation from
  today or an earlier date. The employee ID stays the same, and the joining kit
  keeps the job the employee joined in.
- **Record exit** starts an entry on the Exits & Settlement page. The employee
  turns inactive after the last working day.
- **Activate** asks for a new joining date when someone who left joins again.
  Leave, service and gratuity count from it. The earlier dates are kept, so old
  attendance, payslips and the signed joining kit do not change.

All of these are listed under History in the employee's details.

A settlement adds the unpaid final salaries, leave encashment, gratuity and other
payments, and takes off recoveries. HQ enters these amounts; the page shows the
unused leave and the usual gratuity as a guide. It can be locked once the
clearance list is complete, and then marked as paid.

### Charts and notifications

The Dashboard and most pages show charts for the work done there. HQ can choose
one company; Site HR sees only its own site and no salaries. Every chart can be
shown as a table.

HQ also sees the attendance of every site over the last 14 days on the Dashboard,
weakest site first. Tapping a day lists who came and who was not marked.

The bell lists work that is waiting. It is worked out from the records, so an
entry goes away when the work is done. Each user chooses what it shows in
Settings. Nothing is sent by email.

## Where things live

| To change | Edit |
|---|---|
| Group companies | `server/src/config/companies.js` (used by the API and the web app) |
| Documents required to join | `server/src/config/requiredDocuments.js` |
| PF and ESI rates | `server/src/config/payrollRules.js` |
| Joining-kit wording | `server/src/services/joiningKitText.js` |
| Joining-kit look (colours, header, tables) | `server/src/services/joiningKitLayout.js` |

The joining kit is drawn directly as a PDF; no other software is needed. Its
wording was copied from `server/templates/Utkal-Joining-Kit-Template.docx`,
which is kept for reference only.

## How payroll works

1. An HQ admin sets each employee's monthly salary (Payroll > Salary setup).
2. **Generate payslips** pays `monthly salary x paid days / days in the month`. A person added after the payslips were made gets one with **Generate missing payslip**.
   - Paid in full: present, weekly off, and leave marked in attendance that is
     covered by an approved paid leave request. Half days count as half, or in full
     with approved paid leave for the other half (PL).
   - Not paid: absent, Leave Without Pay, unapproved leave, and days nobody marked.
   - PF is worked out on basic salary up to the limit in `payrollRules.js`:
     Rs 25,000 from 17 September 2026, Rs 15,000 before. September 2026 is worked
     out in two parts.
   - Approved overtime is added, and approved fines, advances and other
     deductions are taken off.
   - Draft payslips of the month before are also made by themselves at the start
     of a month. This can be switched off under Settings > Company policy.
3. HQ adds any bonus, then finalizes. Site HR sees a payslip only
   once it is finalized. Marking it paid is a record; no money is sent.
4. **Download sheets** makes Excel files from the finalized payslips: bank
   payments, salary register, PF and ESI. Bank account, UAN and ESI numbers are
   added in the Bank, PF and ESI tab, which only HQ can open.

The PF and ESI sheets are working papers, not the upload files of the government
portals. Have an accountant confirm the rates before the first real filing.
Also confirm how ESI treats overtime: it is left out here (`payrollRules.js`).
The **Whom to Pay** page lists every finalized salary and settlement with the bank
details, for HQ and Accounts.

## Branding

Colours are in `tailwind.config.js`, chart colours in `src/components/charts/`,
and logos in `src/assets/`.

## Live site

The live site runs on one Ubuntu server. Its database is separate from every
local one: what is entered on one does not appear on the other.

| Part | On the server |
|---|---|
| Web app | Built files in `/opt/hrms/web`, served by Caddy |
| API | `/opt/hrms/server`, run by the `hrms` service on port 5000; Caddy passes `/api` to it |
| Database | MongoDB 8.0, reachable only from the server itself |
| https certificate | Obtained and renewed by Caddy (`/etc/caddy/Caddyfile`) |
| Settings | `/opt/hrms/server/.env` |
| Uploaded documents | `/opt/hrms/server/uploads` |

Pushing to GitHub does not update the live site. To update it:

1. Build the web app with `VITE_API_URL=/api npm run build`. In PowerShell:
   `$env:VITE_API_URL='/api'; npm run build; Remove-Item Env:VITE_API_URL`.
   Without this setting the app looks for the API on the visitor's own computer.
2. Copy the contents of `dist/` to `/opt/hrms/web`.
3. If the API changed, copy `server/` to `/opt/hrms/server`, **leaving out**
   `.env`, `uploads/` and `node_modules/` so the live ones are kept. Then run
   `npm ci --omit=dev` there and `sudo systemctl restart hrms`.
4. Check that https://hrms.utkalgroup.in/api/health answers `"status":"OK"`.

`sudo journalctl -u hrms -n 50` shows the API's latest messages.

### Backups

`server/scripts/backup/` holds a daily backup of the database and the uploaded
documents, kept for 14 days in `/var/backups/hrms/daily`. To install it, copy
the folder to the server and run there:

```bash
sudo install -m 700 hrms-backup.sh /usr/local/sbin/hrms-backup
sudo install -m 644 hrms-backup.service hrms-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now hrms-backup.timer
sudo systemctl start hrms-backup && sudo journalctl -u hrms-backup -n 5 --no-pager
```

These backups are on the server itself, so they help after a mistake but not if
the server is lost. To keep a copy on a Google Drive as well, run
`sudo bash connect-drive.sh` once. It asks for a Google sign-in and for a password
that locks the files before they leave the server. Every daily backup is then
copied, checked and kept there for 60 days.

To get one back: `sudo rclone --config /etc/hrms-backup/rclone.conf copy
locked:<date> ./restore`. On a new server, run `connect-drive.sh` again with the
same Google account and the same password. **Without that password the copies
cannot be opened.**

This repository is public. Never commit `.env` files, passwords, real employee
details or uploaded documents. Files ending in `.local` are ignored by Git.

## Not finished yet

- The live server's backups are not copied to Google Drive until
  `connect-drive.sh` has been run there.
- The live server does not accept attendance machines yet (`/iclock`).
- Notifications are shown in the app only, not sent by email.

Not needed for now: income tax (TDS), and adding employees from an Excel file.
