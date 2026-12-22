# Utkal Group HRMS

HR management system for Utkal Group: employee joining applications, document
verification, approvals, joining-kit PDFs, attendance, leave, tasks and payroll.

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

## Roles

| Role | Access |
|---|---|
| Super Admin | All sites. Creates HQ Admin and Site HR accounts. Can approve with missing documents if a reason is given. |
| HQ Admin | All sites. Verifies and approves employees, and creates Site HR accounts. |
| Site HR | Only employees at the assigned company and site. |

All three can edit an employee while the application is a draft or needs
correction. Only Site HR can submit it, and it is locked after that.

## Where things live

| To change | Edit |
|---|---|
| Group companies | `server/src/config/companies.js` (used by the API and the web app) |
| Documents required to join | `server/src/config/requiredDocuments.js` |
| PF and ESI rates | `server/src/config/payrollRules.js` |
| Joining-kit wording | `server/src/services/joiningKitText.js` |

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

## Before deploying

The API address is fixed to `http://localhost:5000/api` in `src/api/axios.js`.

In Settings, notification and company policy choices are saved in the browser only
and have no effect yet.
