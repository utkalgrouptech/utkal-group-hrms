# Utkal Group HRMS

HR management system for Utkal Group: employee joining applications, document
verification, approvals, joining-kit PDFs, attendance, leave, tasks and payroll.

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
employees, attendance, leave, tasks and payslips for every company, plus one Site
HR login each. `npm run test-data:remove` deletes only those records. It works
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
| Site HR | Only employees at the assigned company and site. |

All three can edit an employee while the application is a draft or needs
correction. Only Site HR can submit it, and it is locked after that. The joining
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
2. **Generate payslips** pays `monthly salary x paid days / days in the month`.
   - Paid in full: present, weekly off, and leave marked in attendance that is
     covered by an approved paid leave request. Half days count as half.
   - Not paid: absent, unpaid or unapproved leave, and days nobody marked.
3. HQ adds any bonus or deduction, then finalizes. Site HR sees a payslip only
   once it is finalized. Marking it paid is a record; no money is sent.

Policy penalties, overtime and leave balances are not calculated automatically.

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

This repository is public. Never commit `.env` files, passwords, real employee
details or uploaded documents. Files ending in `.local` are ignored by Git.

## Not finished yet

- The live server has no automatic backups.
- In Settings, notification and company policy choices are saved in the browser
  only and have no effect.
