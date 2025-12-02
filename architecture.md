**Architecture & Workflows**

This document describes the current architecture, developer workflows, admin workflows, and exact commands for the "Electronic Voting System" repository located at the project root. It also contains security notes, troubleshooting steps, and recommended improvements.

**Overview**

- **Purpose:** Web app for simple electronic voting using Firebase Realtime Database, with an admin panel to manage candidates, `totalVoters`, and to reset votes/voters.
- **Primary tech stack:** Vanilla HTML/CSS/JavaScript frontend, Firebase Realtime Database, Firebase Auth (web SDK), Node.js admin scripts, optional Cloud Function HTTP endpoint (emulated or deployed).

**Repository Key Files**

- **`index.html`, `script.js`**: Main voting page and client logic (listens to `votes`, `totalVoters`, `candidates`).
- **`admin.html`, `admin.js`**: Admin UI for editing candidate metadata and presenting reset/update controls.
- **`auth.js`**: Authentication helpers used by UI.
- **`reset-votes.js`**: Node.js Admin SDK script — backs up and resets `votes` and (optionally) `voters`, can set `totalVoters`.
- **`update-total-voters.js`**: Node.js Admin SDK script — backups previous `totalVoters`, sets new value, reconciles `voters` node.
- **`functions/index.js`**: Cloud Function `resetVotes` (HTTP) scaffold. Protected via a functions config secret (`admin.secret`) and CORS for local/emulator testing.
- **`functions/package.json`**: Cloud Functions dependencies and engines configuration (set to Node 20).

**High-Level Architecture**

- **Clients (Web browsers)**: Use Firebase Web SDK (compat) for auth and read-only DB reads. Client UI displays candidates, logos, vote totals, and shows admin controls when signed in as an admin user.
- **Realtime Database**: Stores `votes` (object of candidate keys -> count), `voters` (indexed by numeric id -> boolean), `totalVoters` (integer), `candidates` (metadata: name, logo).
- **Admin Actions**:
  - Preferred: Run server-side Admin SDK scripts (`reset-votes.js`, `update-total-voters.js`) from a secure machine. These scripts bypass client rules by using a service account.
  - Alternative (dev/test): Use the Cloud Functions emulator locally and call `resetVotes` with the configured secret header.
- **Deployment**: Cloud Functions deploy requires Blaze plan for enabling Artifact Registry / Cloud Build. If you do not want to enable Blaze, use local Admin SDK scripts or emulators.

**Data Model (current)**

- **`votes`**: { candidateId: number }
- **`voters`**: { "1": boolean, "2": boolean, ... } — boolean indicates whether a voter has cast a vote.
- **`totalVoters`**: integer
- **`candidates`**: { candidateId: { name: string, logo: string } }

**Admin Workflows**

1. Reset votes and reconcile voters (safe, server-side)

- Description: Back up `votes` and `voters`, set every candidate vote count to 0, optionally set `totalVoters`, and create `voters` keys `1..N` set to `false`.
- Recommended method (no billing required): run the Admin script locally with a service account (see commands below).

2. Update `totalVoters` only

- Description: Back up prior `totalVoters`, set new value, and reconcile `voters` node to match the new total.

3. Cloud Function HTTP (optional)

- Description: A secured HTTP function `resetVotes` was scaffolded in `functions/index.js`. It performs the same backup/reset/reconcile operations. Use for a hosted endpoint if you enable Blaze and deploy.

**Developer / Admin Commands**

Prerequisites (local): Node.js and npm installed.

- Install project-level dependency used by admin scripts (once):

```bash
cd "C:/Users/Ripple/Downloads/Electronic Voting System"
npm install firebase-admin
```

- Install functions dependencies (if you plan to run or deploy functions):

```bash
cd "C:/Users/Ripple/Downloads/Electronic Voting System/functions"
npm install
```

Service account preparation (one-time):

- Generate a service account JSON from Firebase Console → Project settings → Service accounts → "Generate new private key". Save it securely (example path below).

Set environment variable approach (optional):

```bash
# Bash / Git Bash / WSL
export GOOGLE_APPLICATION_CREDENTIALS="C:/Users/Ripple/Downloads/voting-machine-60e46-firebase-adminsdk-fbsvc-36edce22d5.json"

# PowerShell
$env:GOOGLE_APPLICATION_CREDENTIALS='C:\Users\Ripple\Downloads\voting-machine-60e46-firebase-adminsdk-fbsvc-36edce22d5.json'
```

Run admin scripts (examples)

- Reset votes only (positional):

```bash
node reset-votes.js "C:\Users\Ripple\Downloads\voting-machine-60e46-firebase-adminsdk-fbsvc-36edce22d5.json" votes
```

- Reset votes and voters, set `totalVoters` to 20 (positional):

```bash
node reset-votes.js "C:\Users\Ripple\Downloads\voting-machine-60e46-firebase-adminsdk-fbsvc-36edce22d5.json" all 20
```

- Update `totalVoters` only (flags form supported):

```bash
node update-total-voters.js --key "C:\Users\Ripple\Downloads\voting-machine-60e46-firebase-adminsdk-fbsvc-36edce22d5.json" --newTotal 30
```

Call the local emulator function (if emulator is running)

- Start emulator (PowerShell recommended on Windows):

```powershell
cd "C:\Users\Ripple\Downloads\Electronic Voting System"
firebase functions:config:set admin.secret="local-secret" --project voting-machine-60e46
firebase emulators:start --only functions --project voting-machine-60e46
```

- Call the function from another terminal:

```bash
curl -X POST "http://127.0.0.1:5001/voting-machine-60e46/us-central1/resetVotes" \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: local-secret" \
  -d '{"action":"all","newTotal":20}'
```

Deploy Cloud Functions (requires Blaze billing)

- Set secret and deploy (once Blaze is enabled in Firebase Console):

```bash
firebase functions:config:set admin.secret="YOUR_STRONG_SECRET"
firebase deploy --only functions
```

- After deploy, call the deployed function URL using `x-admin-secret` header (do not put secret in client code).

**Security Notes**

- **Service account JSON:** Treat as a secret. Do not commit to source control. Store it outside the repo or in a secure secrets manager.
- **HTTP secret:** `admin.secret` must never be embedded in frontend code. Only servers or secure admin terminals should store the secret.
- **Database rules:** Keep client rules restrictive so only privileged server-side code (Admin SDK or deployed functions) can reset votes or set `voters` from `true` → `false`.
- **Emulator caution:** When running only the Functions emulator, calls to Firebase services may hit production if you do not run the corresponding service emulators or use a local DB emulator; use service account credentials carefully.

**Backups & Rollback**

- Scripts create backups in the DB under `votes_backup/<timestamp>`, `voters_backup/<timestamp>`, and `totalVoters_backup/<timestamp>` before mutating data. Use these to audit or restore values manually.

**Troubleshooting**

- `Error: Cannot find module 'firebase-admin'` — run `npm install firebase-admin` in the project root.
- `Usage` error from scripts — scripts now support both positional args and `--key` / `--newTotal` style flags. Provide a service account path or set `GOOGLE_APPLICATION_CREDENTIALS`.
- `firebase deploy` failed because project not on Blaze — either enable Blaze billing via Firebase Console or use local admin scripts / emulators.
- Emulator starts then immediately exits (SIGINT): start the emulator interactively in a separate terminal and keep it running; call functions from a different terminal.

**Recommended Improvements**

- Provide a thin admin server (small Express app) that runs behind internal auth to call resets instead of distributing service account keys.
- Add automated tests using the Firebase Emulator Suite to validate reset and reconciliation logic without touching production data.
- Consider a Callable function + Firebase Auth + admin custom-claim model to allow the admin web UI to trigger resets securely without an HTTP secret.

**Contact & Next Steps**

- If you want, I can:
  - Add a small wrapper script that accepts `--project` and maps it to the existing flag form.
  - Add an Express admin app scaffold to host a protected endpoint on your own server.
  - Add emulator-based tests and a `README.md` for maintainers.

---

Generated on: 2025-12-01
