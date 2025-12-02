/**
 * reset-votes.js
 *
 * Server-side script to reset all candidate vote counts to 0 using
 * the Firebase Admin SDK. This script runs with service account privileges
 * and bypasses Realtime Database client rules, so keep the service account
 * secure.
 *
 * Usage:
 * 1. Create a Firebase service account JSON and save it locally (e.g. serviceAccountKey.json).
 * 2. Install dependencies: `npm install firebase-admin`
 * 3. Run: `node reset-votes.js ./serviceAccountKey.json`
 */

// (requires declared below)

/**
 * reset-votes.js
 *
 * Server-side script to reset votes and/or voters and optionally update totalVoters
 * using the Firebase Admin SDK. Runs with service account privileges.
 *
 * Usage examples:
 *  node reset-votes.js ./serviceAccountKey.json votes
 *  node reset-votes.js ./serviceAccountKey.json voters
 *  node reset-votes.js ./serviceAccountKey.json all 250
 *
 * Arguments:
 *  [1] path to serviceAccountKey.json
 *  [2] action: 'votes' | 'voters' | 'all' (default: 'votes')
 *  [3] optional integer newTotal (used only for 'all' or if you want to set totalVoters)
 */

const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

async function main() {
  // Flexible arg parsing: support positional or flags (--key, --action, --newTotal)
  const argv = process.argv.slice(2);
  let keyPath;
  let action = "votes";
  let newTotalArg;

  if (argv.length && argv[0].startsWith("--")) {
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a.startsWith("--")) {
        const eq = a.indexOf("=");
        if (eq > -1) {
          const name = a.slice(2, eq);
          const val = a.slice(eq + 1);
          if (name === "key" || name === "serviceAccount") keyPath = val;
          if (name === "action") action = val.toLowerCase();
          if (name === "newTotal") newTotalArg = val;
        } else {
          const name = a.slice(2);
          const val = argv[i + 1];
          if (name === "key" || name === "serviceAccount") keyPath = val;
          else if (name === "action") action = val.toLowerCase();
          else if (name === "newTotal") newTotalArg = val;
          // consume the value token if present
          if (typeof argv[i + 1] !== "undefined") i++;
        }
      }
    }
  } else {
    keyPath = argv[0];
    if (argv[1]) action = argv[1].toLowerCase();
    if (argv[2]) newTotalArg = argv[2];
  }

  // fallback to GOOGLE_APPLICATION_CREDENTIALS env var when key not provided
  if (!keyPath && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }

  if (!keyPath) {
    console.error(
      "Usage: node reset-votes.js [--key <path>] [--action votes|voters|all] [--newTotal <n>]\n" +
        "Or: node reset-votes.js <path-to-serviceAccountKey.json> [votes|voters|all] [newTotal]"
    );
    process.exit(1);
  }

  const absoluteKeyPath = path.resolve(keyPath);
  if (!fs.existsSync(absoluteKeyPath)) {
    console.error("Service account key file not found:", absoluteKeyPath);
    process.exit(1);
  }

  const serviceAccount = require(absoluteKeyPath);

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: "https://voting-machine-60e46-default-rtdb.firebaseio.com",
  });

  const db = admin.database();
  const votesRef = db.ref("votes");
  const votersRef = db.ref("voters");
  const totalVotersRef = db.ref("totalVoters");

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

    // If newTotalArg is provided, update totalVoters first so we can reconcile voters
    let desiredTotal = null;
    if (newTotalArg) {
      const newTotal = parseInt(newTotalArg, 10);
      if (!isNaN(newTotal) && newTotal >= 0) {
        const prevSnap = await totalVotersRef.once("value");
        const prev = prevSnap.val();
        const totalBackupRef = db.ref(`totalVoters_backup/${timestamp}`);
        await totalBackupRef.set({ previous: prev, updatedAt: timestamp });
        await totalVotersRef.set(newTotal);
        console.log(`totalVoters set to ${newTotal}`);
        desiredTotal = newTotal;
      } else {
        console.warn(
          "newTotal argument is invalid; will attempt to use existing totalVoters value."
        );
      }
    }

    if (action === "votes" || action === "all") {
      const snapshot = await votesRef.once("value");
      const current = snapshot.val();

      if (!current) {
        console.log("No votes node found. Skipping votes reset.");
      } else {
        // Backup current votes
        const backupRef = db.ref(`votes_backup/${timestamp}`);
        await backupRef.set(current);
        console.log("Backup created at votes_backup/" + timestamp);

        // Build reset object preserving candidate keys
        const resetObj = {};
        Object.keys(current).forEach((k) => (resetObj[k] = 0));

        await votesRef.set(resetObj);
        console.log("All candidate votes reset to 0 successfully.");
      }
    }

    if (action === "voters" || action === "all") {
      // Determine desired total voters
      let desired = desiredTotal;
      const votersSnap = await votersRef.once("value");
      const voters = votersSnap.val() || {};

      if (desired === null) {
        // Try to read from totalVoters, else derive from current voters length
        const totalSnap = await totalVotersRef.once("value");
        const totalVal = totalSnap.val();
        if (typeof totalVal === "number") {
          desired = totalVal;
        } else {
          desired = Object.keys(voters).length;
        }
      }

      // Build votersReset with keys 1..desired set to false
      const votersReset = {};
      for (let i = 1; i <= desired; i++) {
        votersReset[String(i)] = false;
      }

      // Backup previous voters node
      const votersBackupRef = db.ref(`voters_backup/${timestamp}`);
      await votersBackupRef.set(voters);
      console.log("Voters backup created at voters_backup/" + timestamp);

      await votersRef.set(votersReset);
      console.log(
        `Voters reconciled to ${desired} entries and reset to false.`
      );
    }

    console.log("Operation completed.");
    process.exit(0);
  } catch (err) {
    console.error("Error during reset:", err);
    process.exit(2);
  }
}

main();
