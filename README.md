# Worker Pay Book

A simple digital notebook for a house-construction contractor. Keep a list of labour workers, record the days they take leave and the money they take, and calculate what is owed for any date range.

Built with MongoDB, Express, React and Node.js (MERN), in plain JavaScript.

---

## Features

**Many contractors, one app**
- Each contractor has their own account and sees **only their own** workers, records, payments, Today page and Excel export. Every database query is filtered by the signed-in contractor, and the tests try to reach another contractor's data in 15 different ways
- Contractors sign in with their **phone number, email or username** plus a **PIN (4–6 digits) or password**
- One **admin** account (you) runs the platform: approve or reject sign-ups, add contractors directly, suspend or reactivate, reset a contractor's PIN, and choose how sign-ups work. The admin sees worker counts, never worker details
- **Sign-up modes:** *sign up, then admin approves* (default), *anyone can sign up*, or *admin creates every account*
- **Work and home workers** in one account: categories (labour, mason, maid, cook, milk, washing...), All / Work / Home filters, and four pay types: monthly, per day, **per unit** (milk, newspaper) and **per piece** (washing); see [Work and home workers](#work-and-home-workers)
- **Delete account**: contractors can permanently delete their own account and all its data (type DELETE + PIN); the admin can delete any contractor (type their username + admin password) or their own admin account; see [Deleting accounts](#deleting-accounts)
- **Sign in with Google** (optional): one tap, verified on the server; see [Sign in with Google](#sign-in-with-google)
- Stays signed in on the phone for 90 days (extended while in use); 5 wrong attempts lock sign-in for 15 minutes
- Phone numbers are not verified by SMS (that costs money per message); password resets use verified email
- **Forgot PIN or password?** Reset with a 6-digit code sent to a verified recovery email (Brevo or Gmail), or with `npm run reset-login` on the server

**Workers**
- Paid **monthly** (salary ÷ 30 per day) or **per day** (fixed daily rate)
- Dashboard shows only name and village; search by either
- **Make inactive** hides a worker who left while keeping all history; **Make active** brings them back. Delete is still there for mistakes

**Records**
- Three independent kinds, any number per date: **leave** (full or **half day**), **money taken** (advance) and **extra pay** (overtime, extra work)
- One Add Entry form can create all three at once, saved together in a transaction
- Records inside a paid period are **locked** so a payment can never silently become wrong

**Salary and payments**
- Calculate any inclusive date range; save it as a frozen snapshot
- **Mark as paid** with amount, date and method (cash, UPI, bank); partial payments allowed
- Whatever is left over **carries forward** into the next calculation, in either direction
- The worker page shows "Paid up to 30 Nov"; the next calculation starts on 1 Dec automatically
- **Send on WhatsApp** (to the worker's number when known) or **Print / Save as PDF** with signature lines

**Other**
- **Telugu / English** switch on every screen (per device)
- Optional **Today** page: mark leave and money taken for every worker on one screen (turn on in Settings)
- **Export to Excel**: workers, records, and salary/payments as a three-sheet .xlsx backup

## Salary rules

| Step | Rule |
|---|---|
| Total days | Calendar days from start to end, **both included** (1 to 30 Nov = 30) |
| Leave days | Per date: **1** if there is any full-day leave, otherwise **0.5** if there is a half-day leave. Several leave records on one date never count more than once |
| Working days | Total days − leave days (can end in .5) |
| Daily wage | Monthly salary ÷ 30, or the worker's daily rate |
| Salary earned | Working days × daily wage |
| Extra pay | Sum of **every** extra-pay record in range |
| Money taken | Sum of **every** money-taken record in range, including several on one date |
| Previous balance | What was left over after the last payment (+ owed to worker, − owed by worker) |
| Final settlement | Salary earned + extra pay − money taken + previous balance |

Above zero shows **Contractor Pays Worker** (green), below zero **Worker Owes Money** (red), zero **No Amount Pending**.

**Payments and carry-forward.** A saved calculation can be marked as paid with any amount from 0 up to the settlement. Example: settlement ₹12,950, paid ₹12,500, so ₹450 carries forward and is added to the next period. If a worker owes ₹3,000 and repays ₹1,000, −₹2,000 carries forward. After a payment:
- records dated up to its end date are locked (undo the payment to change them),
- the next calculation must start after that date,
- only the most recent payment can be undone,
- a saved calculation can only be paid if it still matches the current records; otherwise calculate again.

**Precision.** Money is calculated in integer paise and days in half-day units, with a single half-up rounding at the end. So for a ₹10,000 salary the daily wage displays as ₹333.33, but 30 working days still pays exactly ₹10,000.00.

## Technology

| Part | Stack |
|---|---|
| Frontend | React 18, Vite 6, React Router 7, Axios, Lucide React icons, plain CSS, built-in English/Telugu translations |
| Backend | Node.js, Express 4, Mongoose 8, Helmet, CORS, express-rate-limit, Morgan, dotenv |
| Database | MongoDB (local or Atlas) |
| Tests | Node's built-in test runner (`node --test`) |

---

## Folder structure

```
construction-worker-management/
├── backend/
│   ├── config/db.js                 MongoDB connection
│   ├── controllers/                 HTTP layer: read request, call service, send response
│   │   ├── workerController.js
│   │   ├── entryController.js
│   │   └── salaryController.js
│   ├── middleware/
│   │   ├── errorHandler.js          Central error → JSON
│   │   ├── notFound.js
│   │   └── validateObjectId.js
│   ├── models/
│   │   ├── Worker.js                Monthly or daily pay; active / inactive
│   │   ├── WorkEntry.js             One document per event, no unique date index
│   │   ├── SalaryCalculation.js     Frozen snapshot, with its payment
│   │   ├── Admin.js                 The single contractor login
│   │   └── Session.js               Signed-in devices (token hashes, auto-expire)
│   ├── routes/
│   ├── services/
│   │   ├── salaryService.js         computeSalary(), payments, carry-forward, locking
│   │   ├── entryService.js
│   │   ├── workerService.js
│   │   ├── attendanceService.js     The Today page
│   │   ├── authService.js           Login, sessions, lockout
│   │   └── exportService.js         Excel export
│   ├── scripts/                     db:check, reset-login
│   ├── utils/                       dates, money (paise), validators, transactions, xlsx writer
│   ├── tests/                       unit + integration tests
│   ├── app.js                       Express app (no listen, so it can be tested)
│   ├── server.js                    Starts the server
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── auth/AuthProvider.jsx    Sign-in state; the token is sent with every request
│   │   ├── i18n/                    en.js, te.js and the language switch
│   │   ├── components/              Modal, dialogs, toasts, forms, table, summary, payment, slip
│   │   ├── hooks/useApi.js
│   │   ├── layouts/MainLayout.jsx
│   │   ├── pages/                   One file per route
│   │   ├── services/                Axios API calls
│   │   ├── styles/global.css
│   │   ├── utils/                   Formatting (₹, dates) and client validation
│   │   ├── App.jsx                  Routes
│   │   └── main.jsx
│   └── .env.example
├── Dockerfile               One image: API + built app (optional)
├── docker-compose.yml       App + local MongoDB in one command (optional)
├── .dockerignore
├── render.yaml              One-click deploy on Render (pages + API as one service)
├── frontend/vercel.json     Vercel settings when the pages are hosted there
├── package.json             Root scripts: build / start / test
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js 20 or newer** (`node -v`); React Router 7 requires it
- **npm** (comes with Node)
- **MongoDB**: either MongoDB Atlas (free, nothing to install) or MongoDB Community Server on your computer

### Option A: MongoDB Atlas (recommended)

1. Sign up at https://www.mongodb.com/cloud/atlas and create a **free** cluster. Pick a region close to you (for India, Mumbai).
2. **Database Access → Add New Database User**: password authentication, role *Read and write to any database*. Use a password of letters and digits only to avoid URL-encoding problems. This user is different from your Atlas login.
3. **Network Access → Add IP Address**: add your current IP. Your IP changes when you switch Wi-Fi or mobile data, so add the new one when that happens. `0.0.0.0/0` (anywhere) is fine for development but should not be left on for real data.
4. **Clusters → Connect → Drivers**: copy the `mongodb+srv://...` string and put it in `backend/.env` as `MONGO_URI`, replacing `<db_password>` (including the `< >`).
5. Check it: `cd backend && npm run db:check`

You do not need to add a database name to the string. When it has none, the app uses `construction_workers` (change with `MONGO_DB_NAME`) instead of Atlas's default `test` database. The `construction_workers` database and its collections appear in Atlas after the first worker is saved.

Atlas runs as a replica set, so combined leave + money entries are saved in a real transaction.

**If the connection fails**, both `npm run db:check` and `npm run dev` print the likely cause and fix:

| Error contains | Cause | Fix |
|---|---|---|
| `bad auth` | Wrong database user or password | Use the Database Access user; URL-encode special characters (`@` → `%40`) |
| `querySrv ECONNREFUSED` / `ETIMEOUT` / `ENOTFOUND` | Your network cannot do the SRV DNS lookup Atlas needs (common on college Wi-Fi and some ISPs) | Add `DNS_SERVERS=8.8.8.8,1.1.1.1` to `backend/.env`, or try a mobile hotspot |
| `Server selection timed out` / "IP that isn't whitelisted" | IP not on the access list, port 27017 blocked, or cluster paused | Add your IP in Network Access, try a hotspot, resume the cluster |

### Option B: Local MongoDB

Install MongoDB Community Server from https://www.mongodb.com/try/download/community and start it:

```bash
# Windows: the installer sets it up as a service; or run
net start MongoDB

# macOS (Homebrew)
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community

# Ubuntu (after installing from MongoDB's apt repository)
sudo systemctl start mongod
```

Connection string: `mongodb://127.0.0.1:27017/construction_workers`

A default local install is a *standalone* server, which does not support transactions. The app detects this and falls back to saving the two records one after another, deleting the first if the second fails, so nothing is left half-saved. To get real transactions locally, run MongoDB as a single-node replica set:

```bash
mongod --dbpath /path/to/data --replSet rs0
mongosh --eval "rs.initiate()"
# then use: mongodb://127.0.0.1:27017/construction_workers?replicaSet=rs0
```

---

## Setup and run

### 1. Install

```bash
cd construction-worker-management

cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure environment

```bash
# macOS / Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Windows (Command Prompt)
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Edit `backend/.env` and set `MONGO_URI` (Atlas string, or the local one below), then run `npm run db:check` in `backend`:

```env
MONGO_URI=mongodb://127.0.0.1:27017/construction_workers
PORT=5000
CLIENT_URL=http://localhost:5173
```

`frontend/.env` can stay empty: the app calls `/api` on its own address, and on your laptop Vite forwards that to the backend on port 5000. (An existing `VITE_API_URL=http://localhost:5000/api` line also still works.)

When deployed (`NODE_ENV=production`), also set **`SETUP_CODE`** to a long random value. The first-time "Create your login" screen asks for it, so nobody else can claim a freshly deployed app before the contractor does. Locally it is optional.

`CLIENT_URL` can hold several comma-separated origins (for example to also allow `http://192.168.1.10:5173` when testing from a phone on the same Wi-Fi). Never commit `.env` files; they are in `.gitignore`.

### 3. Start (two terminals)

```bash
# Terminal 1: backend, auto-restarts on changes
cd backend
npm run dev
# → MongoDB connected ... / API running on http://localhost:5000/api

# Terminal 2: frontend
cd frontend
npm run dev
# → open http://localhost:5173 and create the login on first visit
```

Check the API: http://localhost:5000/api/health

**Testing on a phone:** run `npm run dev -- --host` in `frontend`, set `VITE_API_URL=http://<your-computer-ip>:5000/api`, add `http://<your-computer-ip>:5173` to `CLIENT_URL`, restart both, and open `http://<your-computer-ip>:5173` on the phone.

### 4. Try the production build on your laptop (optional)

```bash
npm run build      # installs both parts and builds the app into frontend/dist
npm start          # one server: the app and the API at http://localhost:5000
```

## Run with Docker

Docker is optional; the steps above work without it. With Docker, one command starts the app **and** a local MongoDB (set up as a replica set, so transactions work), and the same image runs on any host that accepts Docker images.

**Files:** `Dockerfile` (the image), `.dockerignore` (keeps `.env` files, `node_modules` and tests out of the image), `docker-compose.yml` (app + MongoDB), `.env.docker.example` (optional settings).

### Everything local, one command
Install Docker Desktop (Windows/macOS) or Docker Engine with the Compose plugin (Linux), then from the project folder:
```bash
docker compose up --build
```
Open http://localhost:5000. The first visit asks you to create the admin account; the setup code is `local-setup-code` unless you change it.

```bash
docker compose logs -f app     # watch the app's output
docker compose down            # stop (your data stays in the "mongo-data" volume)
docker compose down -v         # stop AND delete the local database
```

To change settings (setup code, port, Google, email, or use Atlas instead of the local database), copy `.env.docker.example` to `.env` next to `docker-compose.yml` and edit it. That `.env` is ignored by Git and by Docker builds.

### The image on its own (with MongoDB Atlas)
```bash
docker build -t worker-pay-book .
docker run -d --name worker-pay-book --env-file backend/.env \
  -e SETUP_CODE=choose-a-long-code -p 5000:5000 worker-pay-book
```
`--env-file` passes your Atlas settings at run time; they are never copied into the image.

### What the image does
- Three build stages: the app is built with Vite in the first, only the backend's **production** packages are installed in the second, and the final image contains just those plus the built app (no compilers, dev tools, tests or `.env` files).
- Runs as the unprivileged `node` user (uid 1000), not root.
- `HEALTHCHECK` calls `/api/health`, so `docker ps` shows `healthy`, and hosts can restart a stuck container.
- `docker stop` shuts the server down cleanly (it handles `SIGTERM`).
- In Compose, the app starts only after MongoDB is ready to accept writes.

**Hosting the image:** Render, Railway, Fly.io, Google Cloud Run and similar services can build this `Dockerfile` directly. On Render you can keep using the Node setup in `render.yaml`, which needs no Docker at all.

## Deploy (Render + MongoDB Atlas, free)

The project deploys as **one web service**: the backend serves both the API (`/api/...`) and the built app, so there is one address, no cross-site setup, and refreshing any page works. `render.yaml` in the project root describes everything for Render.

### Before you start
1. **MongoDB Atlas → Security → Network Access → Add IP Address → Allow access from anywhere (`0.0.0.0/0`).** Render's free plan has no fixed IP address, so this is required. Your database user and password still protect the data, so make sure that password is strong.
2. **Email:** create a free Brevo account and an API key (see "Setting up email sending"). Render's free plan blocks Gmail SMTP.
3. **Google sign-in (optional):** have your Client ID ready.

### 1. Put the code on GitHub
From the project folder (the one containing `render.yaml`):
```bash
cd ~/Downloads/construction-worker-management
git init
git add .
git status            # .env files must NOT be listed
git commit -m "Worker Pay Book"
```
Create an **empty private repository** on https://github.com/new (no README), then run the two commands GitHub shows, for example:
```bash
git remote add origin https://github.com/YOUR-NAME/construction-worker-management.git
git branch -M main
git push -u origin main
```
GitHub asks for a username and a **personal access token** (GitHub → Settings → Developer settings → Personal access tokens) instead of your password.

### 2. Create the service on Render
1. Sign up at https://render.com with your GitHub account.
2. **New → Blueprint**, choose your repository, and click **Apply**.
3. Render asks for the values marked `sync: false`:
   - `MONGO_URI`: your Atlas connection string (with `/construction_workers` before the `?` is fine, or no name at all).
   - `BREVO_API_KEY` and `MAIL_FROM`: from Brevo, e.g. `Worker Pay Book <you@gmail.com>` (the sender you verified in Brevo).
   - `GOOGLE_CLIENT_ID`: your Client ID, or leave empty to hide Google sign-in.
4. Render builds and starts the service (about 3–5 minutes). Your address looks like `https://worker-pay-book.onrender.com`.

### 3. First visit: create the admin account
Open your Render address. The first screen asks to **create the admin account** and a **setup code**: find it in Render under your service → **Environment** → `SETUP_CODE` (Render generated a long random value). This stops anyone else from claiming a freshly deployed app.

### 4. Google sign-in (if used)
Google Cloud → Google Auth Platform → **Clients** → your client → **Authorized JavaScript origins → Add URI** → your Render address (e.g. `https://worker-pay-book.onrender.com`, no trailing `/`) → **Save**.

### 5. Hand it to contractors
Send them the link. On Android Chrome: menu → **Add to Home screen**; on iPhone Safari: Share → **Add to Home Screen**. It then opens like an app.

### Updating later
Push to GitHub (`git add . && git commit -m "..." && git push`) and Render deploys the new version automatically.

## Deploy as two services: Vercel (pages) + Render (API)

An alternative to the single Render service above: **Vercel** serves the app pages (fast everywhere, never asleep) and **Render** runs the API. The pages call the API on its own address; sign-in uses tokens, not cookies, so the two sites work together.

**Order matters:** create the Render API first (you need its address), then the Vercel site (you need its address), then tell the API which site may call it.

### 1. Render: the API
1. Atlas → Network Access → **Allow access from anywhere** (`0.0.0.0/0`).
2. Render → **New → Web Service** → your GitHub repository.
3. Settings:
   - **Root Directory**: `backend`
   - **Build Command**: `npm ci --omit=dev`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   - **Instance type**: Free
4. Environment variables:

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `22` |
   | `MONGO_URI` | your Atlas connection string |
   | `SETUP_CODE` | a long random code, e.g. from `openssl rand -hex 24` |
   | `CLIENT_URL` | leave for now; set in step 3 |
   | `BREVO_API_KEY`, `MAIL_FROM` | for "Forgot PIN" emails (optional) |
   | `GOOGLE_CLIENT_ID` | for Sign in with Google (optional) |

5. Create the service. Its address looks like `https://worker-pay-book-api.onrender.com`; `https://…/api/health` must answer `{"success":true,...}`.

### 2. Vercel: the pages
1. Vercel → **Add New → Project** → import the same repository.
2. **Root Directory**: `frontend` (Vercel then detects **Vite**; `frontend/vercel.json` supplies the build, page routing and security headers).
3. Environment variable: `VITE_API_URL` = `https://worker-pay-book-api.onrender.com/api` (your Render address + `/api`).
4. **Deploy**. Your site looks like `https://worker-pay-book.vercel.app`.

`VITE_API_URL` is built into the pages, so after changing it, **redeploy** on Vercel.

### 3. Connect them
1. Render → your API → Environment → `CLIENT_URL` = `https://worker-pay-book.vercel.app` (exactly, no trailing `/`; several addresses separated by commas). Save; Render restarts the API.
2. Google sign-in: add the **Vercel** address to the client's Authorized JavaScript origins (the pages, not the API, talk to Google).
3. Open the Vercel address and create the admin account with your `SETUP_CODE`.

### Good to know
- The API on Render's free plan sleeps after about 15 minutes; the app then shows **"Starting the server…"** for up to a minute on the first visit, and works normally after.
- Vercel **preview** deployments get their own addresses; sign-in works on them only if you add them to `CLIENT_URL`.
- `frontend/vercel.json` allows the API on any `*.onrender.com` address. If the API moves to your own domain, add that domain to `connect-src` in it.
- A custom domain on either side: update `CLIENT_URL` (Render), `VITE_API_URL` (Vercel, then redeploy) and the Google origins.
- Updating: `git push` redeploys both automatically.

### Things to know about the free plan
- The service **sleeps after about 15 minutes without visitors**; the next visit takes around a minute while it wakes up, then it is fast again. A paid instance removes this.
- Atlas free clusters and Brevo free accounts are enough for this app.
- Check `https://YOUR-ADDRESS/api/health` any time: it answers `{"success":true,...}` when the service is up.

### Security in production
- Strict Content-Security-Policy: scripts, styles, fonts and frames are limited to this site, Google sign-in and Google Fonts.
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` so the Google popup can report back, nothing more.
- Behind Render's proxy the real visitor IP is used for rate limits (`trust proxy`).
- App files are cached for a year (their names change on every build); the page itself is never cached, so phones get updates immediately.
- `SETUP_CODE` is required in production to create the admin account.

## Forgot the PIN or password

### Reset by email (recommended)

1. Signed in, open **Settings → Recovery email**, enter an email and your current PIN, then type the 6-digit code that arrives. The dashboard reminds you until this is done.
2. Forgot the PIN later? On the sign-in screen tap **Forgot PIN or password?**, enter that email, then enter the code and a new PIN or password. You are signed in, every other device is signed out, and the email also shows your username.

How the codes are protected: 6 random digits, stored only as a salted hash, valid for 10 minutes and for one use, dead after 5 wrong tries, at most one email a minute and five an hour. The forgot form gives the same answer for any email, so it cannot be used to discover the recovery address. Changing or removing the recovery email needs the current PIN or password.

### Setting up email sending

Pick **one** option and add it to `backend/.env`, then test it:

```bash
cd backend
npm run email:check -- you@example.com
```

**Option A: Brevo (free; required on Render's free plan).** Render's free web services block the SMTP ports, so Gmail SMTP will not work there. Brevo sends over HTTPS instead.
1. Create a free account at https://www.brevo.com
2. Add and verify the address you will send from (Brevo emails it a confirmation link), under **Senders, Domains & IPs → Senders**. A Gmail address is fine.
3. Create an API key under **SMTP & API → API Keys**.
4. In `backend/.env`:
   ```env
   BREVO_API_KEY=xkeysib-...
   MAIL_FROM=Worker Pay Book <the-verified-sender@gmail.com>
   ```

**Option B: Gmail SMTP (fine locally and on paid hosting).**
1. Turn on **2-Step Verification** for the Google account.
2. Create an **App password** at https://myaccount.google.com/apppasswords (a 16-letter code; your normal Gmail password will not work).
3. In `backend/.env`:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=yourname@gmail.com
   SMTP_PASS=abcdefghijklmnop
   MAIL_FROM=Worker Pay Book <yourname@gmail.com>
   ```

**Neither set:** while developing, codes are printed in the backend terminal (the app says so on screen). In production the "Forgot" link is hidden and you use the command below.

### Reset from the server

If there is no recovery email, or no access to it, on the computer or server where the backend runs:

```bash
cd backend
npm run reset-login
```

It asks which account (phone, email or username), then a new PIN or password (typed input is hidden), and signs that account out everywhere. It works for the admin account too. The admin can also reset a contractor's PIN from the Contractors page.

## Work and home workers

One account can keep **both** kinds of people: workers at the site and helpers at home. Every worker has a **category**, and each category belongs to a **group**:

| Group | Categories |
|---|---|
| **Work** | Construction labour, Mason, Helper, Carpenter, Other (your own name) |
| **Home** | Maid, Cook, Driver, Milk, Newspaper, Washing / ironing, Watchman, Other (your own name) |

The worker list and the Today page have **All / Work / Home** filters, and search also matches the category. Home workers do not need a village (an optional area or address instead). Workers saved before categories existed become *Construction labour* (Work) automatically on the next start.

### Four ways to pay
Picking a category suggests the usual one; any worker can use any of them.

| Pay type | Example | How it is counted |
|---|---|---|
| **Monthly** | maid ₹4,500 a month | salary ÷ 30 per day, minus leave (as before) |
| **Per day** | helper ₹600 a day | days worked × daily rate (as before) |
| **Per unit** | milk 1.5 litre a day at ₹60 | every day counts the usual quantity, except days marked **Not delivered** (0) or a recorded quantity for that day (which replaces the usual one; several records on one day add up). Usual quantity 0 = only recorded deliveries count (e.g. water cans) |
| **Per piece** | washing ₹10 per clothes | pieces recorded in the period × price |

Money taken, extra pay, carry-forward, partial payments, locked paid periods, WhatsApp and PDF slips work the same for all four. For Home workers the result reads **You Pay / They Owe You**; per-unit and per-piece calculations are shown as a **bill**. Totals use exact whole-paisa arithmetic: for example 365 days × 1.25 L × ₹57.33 = ₹26,156.81.

## Heavy use: how the app stays up

The server is built to **slow down gracefully instead of crashing** when many people use it at once:

| Protection | What it does |
|---|---|
| Overload guard | At most 100 requests are worked on at once (`MAX_IN_FLIGHT_REQUESTS`). Extra requests get an instant "busy, try again" (503) instead of everyone waiting until the server falls over. If the server is ever frozen for a full second (`MAX_EVENT_LOOP_LAG_MS`), it refuses new work until it recovers. The health check is always answered, so the host never restarts a busy but healthy server. |
| Automatic retry in the app | "Busy" answers are retried after 1, 2 and 4 seconds (with a little randomness so phones don't retry together). Loading data is also retried after a network blip or while a sleeping server wakes. Saving is never repeated after a network error, so an advance or leave can't be recorded twice. |
| Per-visitor limit | 3,000 requests per 15 minutes per IP address (`API_RATE_LIMIT`), plus stricter limits on sign-in and reset codes. |
| Heavy work | Excel exports: at most 2 at a time on the server and one per account. A calculation covers at most 5 years. Lists are paged (at most 100 records a page). Request bodies are limited to 100 KB. |
| Database | A bounded pool of 20 connections (`MONGO_POOL_SIZE`); after a network blip Mongoose reconnects by itself, and requests during the blip get "try again" (503) instead of a crash. |
| Crash safety | A forgotten promise error is logged and the server keeps running. A truly unexpected error stops the server cleanly (finishing running requests first), and Render, Docker or nodemon start a fresh copy within seconds. Slow or stuck connections time out. |
| Cheap logging | In production only problems are logged, not every request. |

### Load test

`npm run load:test` (in `backend`, no extra packages) simulates many people using the app at once and reports speed, errors and whether the server stayed up:

```bash
npm run load:test -- --url http://localhost:5000 --user raju --secret 4826 --users 50 --seconds 30
```

Use it only on your own server, and keep `--users` small on a free online plan. Measured on a single shared CPU core (the test program, the server and MongoDB all on it), with 30 workers and 450 records:

| Scenario | Result |
|---|---|
| 50 users, constant activity | 2,418 requests, 100% answered, median 195 ms, 0 errors |
| 200 users at a realistic pace | 96.7% answered at once, the rest "busy" (retried by the app), median 31 ms, 0 errors |
| 500 users firing non-stop (torture test) | 0 errors, 0 crashes, health check answered throughout, memory 150–230 MB |

The free Render plan has much less CPU than this test machine, so it handles fewer people at once; when it is full, people see a short wait (automatic retries), not an error page. A paid instance gives more room.

## Deleting accounts

Deleting is permanent. With MongoDB Atlas everything is removed in **one transaction** (all or nothing); without transactions the order (devices signed out, then data, then the account) makes an interrupted delete safe to repeat. Other accounts are never touched.

| Who | Where | Confirmation | What is deleted |
|---|---|---|---|
| A contractor, their own account | Settings → Delete account | type `DELETE` + their PIN / password | the account, all its workers, records, salary calculations and payments, and every signed-in device. An "Download Excel file" button is offered first |
| The admin, a pending or rejected sign-up | Contractors → Delete | a simple confirm | the sign-up (it has no data) |
| The admin, an active or suspended contractor | Contractors → Delete account | type the contractor's **username** + the **admin's** password / PIN | the same as above; the admin only sees the number of workers, never their details |
| The admin, their own account | Settings → Delete account | type `DELETE` + password / PIN | only the admin account. Contractors and their data stay and keep working; the app returns to **first-time setup**, which needs `SETUP_CODE` in production |

After deleting, the phone number, email and username are free to be used for a new account.

## Sign in with Google

Optional. When `GOOGLE_CLIENT_ID` is set in `backend/.env`, the sign-in page shows Google's official button, and Settings gets a "Sign in with Google" section. Without it, nothing changes.

### How it stays secure

- The browser only receives Google's signed **ID token**; the **server verifies it**: Google's signature (RS256, keys fetched from Google), that it was issued **for this app's Client ID**, by Google, not expired, and that Google has **verified the email**.
- **No replay:** every button press uses a single-use random value (nonce) from the server, which must appear inside Google's signed token and is used up on arrival.
- **Linked by Google's permanent account id**, never by email alone. If someone presses Google with an email that already has an account here, they are told to sign in with their PIN and connect Google in Settings; accounts are never taken over by a matching email.
- Approval, suspension and the admin's sign-up mode apply exactly as for PIN sign-in.
- New accounts created with Google still choose a **backup PIN**, so losing access to Google never locks a contractor out. Disconnecting Google needs that PIN.
- No client secret is used or stored; the Client ID is public by design.

### Setup (about 10 minutes, free)

1. Open https://console.cloud.google.com/ and create a project (for example "Worker Pay Book").
2. **Google Auth Platform → Branding** (older consoles: **OAuth consent screen**): app name, support email, developer email. Audience: **External**. Only the basic sign-in information (name, email) is used, which does not need Google's app review.
3. **Audience → Publish app**, otherwise only the test users you list can sign in.
4. **Clients → Create client → Web application.** Under **Authorized JavaScript origins** add:
   - `http://localhost` and `http://localhost:5173` (for your laptop)
   - your live frontend URL later, e.g. `https://worker-pay-book.vercel.app`

   No redirect URI is needed.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) into `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=1234567890-abcdefg.apps.googleusercontent.com
   ```
6. Restart the backend. The frontend reads the Client ID from the backend, so there is nothing to set there.

If the Google button shows an error such as "origin not allowed", the address in the browser bar is missing from **Authorized JavaScript origins** (it must match exactly, including `http`/`https` and the port). If your hosting adds a `Cross-Origin-Opener-Policy` header, it must be `same-origin-allow-popups`.

## Upgrading from an earlier version

Nothing to do by hand. When the backend starts it upgrades the database automatically and prints what it did:

- The **old single login** becomes the first **contractor account**, with the same username and PIN, and its recovery email stays confirmed.
- **All existing workers, records and calculations** are given to that contractor.
- Old sign-in sessions are cleared, so devices sign in once more.
- The first time you open the app you are asked to **create the admin account** (that is you, the owner).

Older data rules still apply: workers without a pay type count as monthly, without a status as active, and old leave records as full days. If you ever have records from a version that had no login at all, the admin's Contractors page shows them with a button to give them to a contractor.

## Tests

```bash
cd backend
npm test
```

This runs the unit tests for the salary calculation (half days, extra pay, daily rates, carry-forward), validators and schemas (no database needed).

To also run the API integration tests, which cover all 18 original scenarios plus login, lockout, payments, locking, carry-forward, archiving, attendance and Excel export end to end, point them at a **throwaway** database (it is dropped afterwards):

```bash
# macOS / Linux
TEST_MONGO_URI="mongodb://127.0.0.1:27017/cwm_test" npm test

# Windows PowerShell
$env:TEST_MONGO_URI="mongodb://127.0.0.1:27017/cwm_test"; npm test
```

| Requirement | Test |
|---|---|
| 1–2 Add several workers, edit one | `api.integration` |
| 3 Delete worker removes entries | `api.integration` |
| 4–8 Leave only, money only, both on one date, repeats on one date | `api.integration`, `validators` |
| 9–10 Edit/delete one record leaves the others | `api.integration` |
| 11–14 30-day period, duplicate leave dates, same-date money, out-of-range records | `salaryService`, `api.integration` |
| 15–16 Negative and zero settlement | `salaryService`, `api.integration` |
| 17 Invalid date ranges | `validators`, `api.integration` |
| 18 Saved calculations unchanged after edits | `api.integration` |

---

## API

Base URL: `http://localhost:5000/api`. Dates are `"YYYY-MM-DD"` strings; amounts are rupees (up to 2 decimals).

Success: `{ "success": true, "data": ..., "message"?: "...", "meta"?: {...} }`
Error: `{ "success": false, "message": "...", "errors"?: { "field": "message" } }`

Status codes: `200` OK, `201` created, `400` validation error or malformed id, `404` not found, `413` body too large, `429` too many requests, `503` database unreachable, `500` server error.

Every endpoint except `/health` and `/auth/status|setup|login` needs `Authorization: Bearer <token>`; otherwise `401` with `code: "AUTH_REQUIRED"`. Some errors carry a `code`: `PERIOD_LOCKED`, `STALE_CALCULATION`, `BAD_CREDENTIALS`, `LOCKED`.

### Login

| Method | Path | Notes |
|---|---|---|
| GET | `/auth/status` | `{ setupRequired, emailRecovery, emailPreview }` |
| POST | `/auth/setup` | First run: creates the **admin** `{ username, credentialType: "PIN" \| "PASSWORD", secret, setupCode? }` → `{ token, user }` |
| POST | `/auth/signup` | Contractor `{ name, phone, email?, username, credentialType, secret }` → `{ status: "PENDING" }` or `{ status: "ACTIVE", token, user }` |
| POST | `/auth/login` | `{ identifier, secret }` where identifier is a phone, email or username → `{ token, user }`. `403` with `ACCOUNT_PENDING`, `ACCOUNT_REJECTED` or `ACCOUNT_SUSPENDED` |
| PUT | `/auth/profile` | `{ name, phone }` |
| POST | `/auth/google/nonce` | Single-use value to pass to Google's button (valid 10 minutes) |
| POST | `/auth/google` | `{ credential }` (Google ID token) → `{ token, user }`, or `{ needsSignup, signupTicket, profile }` for a new Google user. Errors: `GOOGLE_INVALID`, `GOOGLE_EMAIL_UNVERIFIED`, `GOOGLE_NOT_LINKED` |
| POST | `/auth/google/signup` | `{ signupTicket, name, phone, username, credentialType, secret }`; email comes from Google, already verified |
| POST | `/auth/google/link` | Signed in: `{ credential }` connects Google to this account |
| POST | `/auth/google/unlink` | Signed in: `{ currentSecret }` |
| POST | `/auth/account/delete` | Signed in: `{ confirm: "DELETE", currentSecret }`; permanently deletes this account (and, for a contractor, all its data). Returns `{ role, deleted: { account, workers, records, calculations }, setupRequired }` |
| GET | `/auth/me` | Current user |
| POST | `/auth/logout` | Ends this session |
| POST | `/auth/logout-others` | Ends every other session |
| PUT | `/auth/credentials` | `{ currentSecret, username, credentialType, secret }`; signs out other devices |
| POST | `/auth/forgot` | `{ email, lang? }`; emails a reset code if it is the recovery email. Same reply either way |
| POST | `/auth/reset` | `{ email, code, credentialType, secret }` → `{ token, user }`; signs out all other devices |
| POST | `/auth/recovery-email` | Signed in: `{ email, currentSecret, lang? }`; emails a confirmation code |
| POST | `/auth/recovery-email/verify` | Signed in: `{ code }`; saves the email |
| POST | `/auth/recovery-email/remove` | Signed in: `{ currentSecret }` |

### Admin (admin account only)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/contractors?status=PENDING\|ACTIVE\|SUSPENDED\|REJECTED` | With worker counts; `meta.counts` per status |
| POST | `/admin/contractors` | Create an active contractor (same fields as sign-up) |
| POST | `/admin/contractors/:id/approve\|reject\|suspend\|reactivate` | Suspending signs them out everywhere |
| POST | `/admin/contractors/:id/reset-secret` | `{ credentialType, secret }` |
| DELETE | `/admin/contractors/:id` | Pending / rejected: no body. Active / suspended: `{ confirmUsername, currentSecret }` (the admin's own). Deletes the account with all its workers, records and calculations |
| GET / PUT | `/admin/settings` | `{ signupMode: "APPROVAL" \| "OPEN" \| "ADMIN_ONLY" }`, plus counts of unassigned old records |
| POST | `/admin/assign-old-data` | `{ contractorId }` |

Everything below is for **contractor accounts** and only ever touches the signed-in contractor's data (another contractor's ids return `404`).

### Workers

| Method | Path | Notes |
|---|---|---|
| GET | `/workers?status=ACTIVE\|INACTIVE&group=WORK\|HOME` | `_id`, `name`, `village`, `category`, `group` only (no pay or phone); `meta.counts` has active/inactive totals and `groups: { WORK, HOME }` |
| POST | `/workers` | `{ name, village (required for Work), phone?, category, categoryLabel? (for OTHER_*), payType, ... }` with `monthlySalary` (MONTHLY), `dailyRate` (DAILY), `unitName, unitRate, dailyQuantity` (PER_UNIT) or `taskName, taskRate` (PER_TASK) |
| GET | `/workers/:id` | Full worker plus `settlement: { settledUpTo, balance }` |
| PUT | `/workers/:id` | Any fields; records are not touched |
| POST | `/workers/:id/archive` | Make inactive |
| POST | `/workers/:id/restore` | Make active |
| DELETE | `/workers/:id` | Also deletes their entries and calculations |

### Records

| Method | Path | Notes |
|---|---|---|
| GET | `/workers/:workerId/entries?page=1&limit=20` | Newest first |
| POST | `/workers/:workerId/entries` | `{ date, leave: "NONE" \| "HALF" \| "FULL", reason?, amount?, extraPay?, quantity? }` → 1 to 4 records. `quantity` is only for per-unit workers (saved as `QUANTITY`, units delivered that day) and per-piece workers (saved as `TASK`); for per-unit workers `leave: "FULL"` means *not delivered* |
| PUT | `/entries/:entryId` | Any of `{ type, leaveDuration, date, reason, amount, quantity }`; `QUANTITY` / `TASK` must fit how the worker is paid |
| DELETE | `/entries/:entryId` | This record only |

Creating, editing or deleting a record dated inside a paid period returns `409 PERIOD_LOCKED`.

### Salary and payments

| Method | Path | Notes |
|---|---|---|
| POST | `/workers/:workerId/calculate` | `{ startDate, endDate }`; not saved. Start must be after the last paid period |
| POST | `/workers/:workerId/calculations` | Recalculates on the server and saves a snapshot |
| GET | `/workers/:workerId/calculations` | Saved calculations, newest period first |
| GET | `/calculations/:id` | One snapshot plus `actions: { canMarkPaid, canUndoPayment, canDelete }` |
| DELETE | `/calculations/:id` | Only if not paid |
| POST | `/calculations/:id/payment` | `{ amount, paidOn, method: "CASH" \| "UPI" \| "BANK", note? }` |
| DELETE | `/calculations/:id/payment` | Undo; latest payment only |

### Attendance and export

| Method | Path | Notes |
|---|---|---|
| GET | `/attendance?date=YYYY-MM-DD` | Active workers with their records that day and whether the date is locked |
| POST | `/attendance` | `{ date, items: [{ workerId, leave, amount?, reason? }] }`; skips leave for workers who already have it |
| GET | `/export/excel` | `.xlsx` download |

## Design notes

- **Calendar dates** are stored at UTC midnight and always formatted in UTC, so a date never shifts by a day because of time zones.
- **No unique index** on `workerId + date`; there is only a normal index for fast listing and range queries. A schema test guards this.
- **The server never trusts client numbers.** Saving a calculation recomputes it from the database.
- **Data isolation:** workers, records and calculations each carry `contractorId`; every service function takes the signed-in contractor's id and includes it in every query, so another contractor's ids behave exactly like ids that do not exist.
- **Security:** PINs and passwords hashed with scrypt (built into Node, no native build); sessions are random tokens stored only as SHA-256 hashes and expire automatically; login lockout plus rate limiting; Helmet headers, CORS restricted to `CLIENT_URL`, 100 KB body limit, ObjectId validation, and Mongoose `sanitizeFilter` so request data cannot inject query operators.
- **Why a bearer token, not a cookie:** the frontend and backend are usually on different domains when deployed (for example Vercel and Render), and browsers increasingly block cross-site cookies.
- **Google ID tokens** are verified with `jose` (no dependencies of its own) against Google's published keys.
- **Email** uses nodemailer (no dependencies of its own) for SMTP, and plain `fetch` for Brevo's API.
- **Excel export** is written by a small built-in generator (`utils/xlsx.js`) instead of a library, to avoid adding about 190 packages.
- **Telugu text** was written for everyday use (for example అడ్వాన్సు for money taken). Have a native speaker review it before real use; all text is in `frontend/src/i18n/te.js`.
- **Add entry / Edit entry / Mark as paid** are dialogs on their pages rather than separate URLs, so the contractor never loses their place.
