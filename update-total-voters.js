/**
 * update-total-voters.js
 *
 * Server-side script to update the `totalVoters` count using the Firebase Admin SDK.
 * Run this from a secure environment using a service account key.
 *
 * Usage:
 *  node update-total-voters.js <path-to-serviceAccountKey.json> <newTotal>
 */

const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

async function main() {
  // Flexible arg parsing: support positional or flags (--key, --newTotal)
  const argv = process.argv.slice(2);
  let keyPath;
  let newTotalArg;

  if (argv.length && argv[0].startsWith("--")) {
    // parse flags: --key=path --newTotal=20 or --key path --newTotal 20
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i];
      if (a.startsWith("--")) {
        const eq = a.indexOf("=");
        if (eq > -1) {
          const name = a.slice(2, eq);
          const val = a.slice(eq + 1);
          if (name === "key" || name === "serviceAccount") keyPath = val;
          if (name === "newTotal") newTotalArg = val;
        } else {
          const name = a.slice(2);
          const val = argv[i + 1];
          if (name === "key" || name === "serviceAccount") keyPath = val;
          else if (name === "newTotal") newTotalArg = val;
          // consume the value token if present
          if (typeof argv[i + 1] !== "undefined") i++;
        }
      }
    }
  } else {
    // positional: <serviceAccount> <newTotal>
    keyPath = argv[0];
    newTotalArg = argv[1];
  }

  // fallback to GOOGLE_APPLICATION_CREDENTIALS env var when key not provided
  if (!keyPath && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }

  if (!keyPath || typeof newTotalArg === "undefined") {
    console.error(
      "Usage: node update-total-voters.js [--key <path>] --newTotal <number>\n" +
        "Or: node update-total-voters.js <path-to-serviceAccountKey.json> <newTotal>"
    );
    process.exit(1);
  }

  const newTotal = parseInt(newTotalArg, 10);
  if (isNaN(newTotal) || newTotal < 0) {
    console.error("<newTotal> must be a non-negative integer.");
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
  const totalVotersRef = db.ref("totalVoters");
  const votersRef = db.ref("voters");

  try {
    // Optional: backup previous value
    const snapshot = await totalVotersRef.once("value");
    const previous = snapshot.val();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupRef = db.ref(`totalVoters_backup/${timestamp}`);
    await backupRef.set({ previous, updatedAt: timestamp });
    console.log(
      "Backup of previous totalVoters created at totalVoters_backup/" +
        timestamp
    );

    // Set the new total
    await totalVotersRef.set(newTotal);
    console.log(`Successfully set totalVoters to ${newTotal}`);

    // Reconcile voters node: create or remove voter entries to match new total
    try {
      const votersSnap = await votersRef.once("value");
      const currentVoters = votersSnap.val() || {};
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const votersBackupRef = db.ref(`voters_backup/${timestamp}`);
      await votersBackupRef.set(currentVoters);
      console.log("Voters backup created at voters_backup/" + timestamp);

      const newVotersObj = {};
      for (let i = 1; i <= newTotal; i++) {
        newVotersObj[String(i)] = false;
      }

      await votersRef.set(newVotersObj);
      console.log(`Reconciled voters node to ${newTotal} entries.`);
    } catch (err) {
      console.error("Warning: failed to reconcile voters node:", err);
    }
    process.exit(0);
  } catch (err) {
    console.error("Error updating totalVoters:", err);
    process.exit(2);
  }
}

main();
