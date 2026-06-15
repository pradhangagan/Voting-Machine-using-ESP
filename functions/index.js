const functions = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors")({ origin: true });

// Initialize Firebase Admin with emulator support
// When running in emulator, use local database URL
// When in production, use default initialization
const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";

if (isEmulator) {
  console.log("🧪 Running in Firebase Emulator mode");
  admin.initializeApp({
    projectId: "voting-machine-60e46",
    databaseURL: "http://127.0.0.1:9001",
  });
  // Connect to the local emulator
  admin.database().useEmulator("127.0.0.1", 9001);
} else {
  console.log("🚀 Running in production mode");
  admin.initializeApp();
}

const db = admin.database();

/**
 * HTTP reset function (protected by environment variable secret)
 * POST JSON body: { action: 'votes'|'voters'|'all', newTotal?: number }
 * Secret must be provided via header: x-admin-secret: <secret>
 * Environment variable ADMIN_SECRET must be set in Firebase Functions
 */
exports.resetVotes = functions.https.onRequest(
  { secrets: ["ADMIN_SECRET"] },
  (req, res) => {
    // enable CORS for browser responses (still require secret)
    return cors(req, res, async () => {
      if (req.method !== "POST") return res.status(405).send("Use POST");

      // validate secret stored in environment variable (trim whitespace)
      const providedRaw =
        req.get("x-admin-secret") || (req.body && req.body._secret);
      const provided = providedRaw ? String(providedRaw).trim() : providedRaw;
      const expectedRaw = process.env.ADMIN_SECRET;
      const expectedSecret = expectedRaw
        ? String(expectedRaw).trim()
        : expectedRaw;

      const providedPresent = !!provided;
      const expectedPresent = !!expectedSecret;

      if (!expectedPresent || provided !== expectedSecret) {
        console.warn("Unauthorized reset attempt", {
          providedPresent,
          expectedPresent,
          providedLength: provided ? provided.length : 0,
          expectedLength: expectedSecret ? expectedSecret.length : 0,
          path: req.path || req.originalUrl,
          method: req.method,
        });
        return res.status(403).json({ ok: false, error: "Forbidden" });
      }

      const action = (req.body.action || "votes").toLowerCase();
      const newTotal =
        typeof req.body.newTotal !== "undefined"
          ? parseInt(req.body.newTotal, 10)
          : undefined;

      try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const votesRef = db.ref("votes");
        const votersRef = db.ref("voters");
        const totalRef = db.ref("totalVoters");

        // Optionally set total first
        let desiredTotal = null;
        const validNumber =
          typeof newTotal === "number" && !isNaN(newTotal) && newTotal >= 0;
        if (validNumber) {
          const prev = (await totalRef.once("value")).val();
          await db
            .ref(`totalVoters_backup/${timestamp}`)
            .set({ previous: prev, updatedAt: timestamp });
          await totalRef.set(newTotal);
          desiredTotal = newTotal;
        }

        // Reset votes (always reset voters too)
        if (action === "votes" || action === "all") {
          const snap = await votesRef.once("value");
          const current = snap.val() || {};
          await db.ref(`votes_backup/${timestamp}`).set(current);

          // Ensure default candidate keys exist if none are present
          if (Object.keys(current).length === 0) {
            current.candidate1 = 0;
            current.candidate2 = 0;
            current.candidate3 = 0;
          }

          const resetObj = {};
          Object.keys(current).forEach((k) => (resetObj[k] = 0));
          await votesRef.set(resetObj);

          // ALWAYS reset voters when resetting votes
          let desired = desiredTotal;
          if (desired === null) {
            const totalSnap = await totalRef.once("value");
            if (typeof totalSnap.val() === "number") {
              desired = totalSnap.val();
            } else {
              desired = Object.keys(
                (await votersRef.once("value")).val() || {}
              ).length;
            }
          }

          const votersSnap = await votersRef.once("value");
          const currentVoters = votersSnap.val() || {};
          await db.ref(`voters_backup/${timestamp}`).set(currentVoters);

          const newVoters = {};
          for (let i = 1; i <= desired; i++) newVoters[String(i)] = false;
          await votersRef.set(newVoters);
        }

        // Reset and reconcile voters (for backward compatibility)
        if (action === "voters") {
          let desired = desiredTotal;
          if (desired === null) {
            const totalSnap = await totalRef.once("value");
            if (typeof totalSnap.val() === "number") {
              desired = totalSnap.val();
            } else {
              desired = Object.keys(
                (await votersRef.once("value")).val() || {}
              ).length;
            }
          }

          const votersSnap = await votersRef.once("value");
          const currentVoters = votersSnap.val() || {};
          await db.ref(`voters_backup/${timestamp}`).set(currentVoters);

          const newVoters = {};
          for (let i = 1; i <= desired; i++) newVoters[String(i)] = false;
          await votersRef.set(newVoters);
        }

        return res.status(200).json({ ok: true, action, newTotal });
      } catch (err) {
        console.error("resetVotes error:", err);
        return res.status(500).json({ ok: false, error: String(err) });
      }
    });
  }
);
