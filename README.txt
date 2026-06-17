# FUDSERVE — Setup Guide

## Project Structure

```
fudserve/
├── schema.sql              ← PostgreSQL database schema
├── backend/
│   ├── app.py              ← Flask API (all routes)
│   ├── requirements.txt    ← Python dependencies
│   └── .env.example        ← Copy to .env and fill in
└── frontend/
    ├── index.html
    ├── login.html
    ├── register.html
    ├── dashboard.html
    ├── script.js           ← Talks to Flask API
    └── style.css
```

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Python | 3.10+ | https://python.org |
| PostgreSQL | 14+ | https://postgresql.org |
| pip | latest | comes with Python |

---

## Step 1 — Create the PostgreSQL database

Open your terminal and run:

```bash
# Log into PostgreSQL
psql -U postgres

# Inside psql, create the database
CREATE DATABASE fudserve_db;
\q
```

Then run the schema to create all tables:

```bash
psql -U postgres -d fudserve_db -f schema.sql
```

You should see output like:
```
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
...
CREATE VIEW
```

---

## Step 2 — Configure the backend

```bash
cd backend

# Copy the example env file
cp .env.example .env
```

Open `.env` and fill in your values:

```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=fudserve_db
DB_USER=postgres
DB_PASSWORD=your_actual_postgres_password

SECRET_KEY=make_this_a_long_random_string_like_50_characters

DEBUG=True
```

---

## Step 3 — Install Python dependencies

```bash
cd backend
pip install -r requirements.txt
```

---

## Step 4 — Run the Flask backend

```bash
cd backend
python app.py
```

You should see:
```
 * Running on http://127.0.0.1:5000
```

Leave this terminal open — the backend must be running.

---

## Step 5 — Open the frontend

The frontend is plain HTML/CSS/JS — no build step needed.

**Option A: VS Code Live Server (recommended)**
- Install the "Live Server" extension in VS Code
- Right-click `frontend/index.html` → "Open with Live Server"
- It will open at `http://127.0.0.1:5500`

**Option B: Any local HTTP server**
```bash
cd frontend
python -m http.server 8080
# Then open http://localhost:8080
```

> ⚠️ Do NOT open the HTML files by double-clicking them (file://).
> Session cookies require HTTP, so you must use a local server.

---

## How It Works — Architecture

```
Browser (HTML/CSS/JS)
        │
        │  fetch() with credentials: "include"
        │  (sends session cookie automatically)
        ▼
Flask API  (localhost:5000)
        │
        │  psycopg2 prepared statements
        ▼
PostgreSQL (localhost:5432)
        fudserve_db
```

Every page action (register, login, book, accept, rate) calls a
REST endpoint in `app.py`. Flask stores the logged-in user in a
server-side session cookie. No passwords or tokens are stored in
the browser.

---

## API Endpoints Reference

| Method | Path | Who | What |
|--------|------|-----|------|
| POST | /api/register | Anyone | Create account |
| POST | /api/login | Anyone | Login, sets session cookie |
| POST | /api/logout | Logged in | Clear session |
| GET  | /api/me | Logged in | Get current user info |
| GET  | /api/services | Anyone | List all services |
| POST | /api/services | Provider | Add a service |
| DELETE | /api/services/:id | Provider (owner) | Delete own service |
| POST | /api/bookings | Student | Book a service |
| GET  | /api/bookings/mine | Student | My booking history |
| GET  | /api/bookings/requests | Provider | Pending bookings |
| GET  | /api/bookings/history | Provider | Accepted/rejected bookings |
| PATCH | /api/bookings/:id/status | Provider | Accept or Reject |
| DELETE | /api/bookings/:id | Student | Delete a booking |
| POST | /api/reviews | Student | Rate a completed booking |
| GET  | /api/bookings/count | Logged in | Total booking count |

---

## Common Errors & Fixes

**"Database connection failed"**
- Check your `.env` DB_PASSWORD is correct
- Make sure PostgreSQL is running: `pg_ctl status` or check Services on Windows

**"CORS error" in browser console**
- Make sure you are opening the frontend via HTTP (Live Server), not `file://`
- Make sure Flask is running on port 5000

**"Not authenticated" on dashboard**
- Session cookie requires both frontend and backend to be on HTTP
- Do not use `file://` protocol

**Port 5000 already in use**
- Change the port at the bottom of `app.py`: `app.run(port=5001)`
- Update the `API` constant in `script.js` to match

---

## Security Notes (for production)

- [ ] Set `DEBUG=False` in `.env`
- [ ] Use a strong random `SECRET_KEY` (50+ chars)
- [ ] Enable HTTPS (use nginx + certbot)
- [ ] Restrict CORS `origins` in `app.py` to your actual domain
- [ ] Set `SESSION_COOKIE_SECURE = True` in app config (requires HTTPS)
- [ ] Use a non-root PostgreSQL user with only the needed permissions
- [ ] Never commit `.env` to git — add it to `.gitignore`