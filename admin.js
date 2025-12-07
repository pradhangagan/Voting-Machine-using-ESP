// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyArs1xlaTs5ddosnw1KukglkzUyzVVpR1g",
  authDomain: "voting-machine-60e46.firebaseapp.com",
  databaseURL: "https://voting-machine-60e46-default-rtdb.firebaseio.com",
  projectId: "voting-machine-60e46",
  storageBucket: "voting-machine-60e46.firebasestorage.app",
  messagingSenderId: "358426791540",
  appId: "1:358426791540:web:3e873ce9a5a113d9d8cb21",
  measurementId: "G-P4C6Q9ZWEY",
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const database = app.database();
const auth = firebase.auth();

// Get references to Firebase nodes
const votesRef = database.ref("votes");
const totalVotersRef = database.ref("totalVoters");
const candidatesRef = database.ref("candidates");

// DOM elements
const userEmailElement = document.getElementById("user-email");
const logoutBtn = document.getElementById("logout-btn");
const totalVotesElement = document.getElementById("total-votes");
const leadingCandidateElement = document.getElementById("leading-candidate");
const totalRegisteredVotersElement = document.getElementById(
  "total-registered-voters"
);
const uncastedVotesElement = document.getElementById("uncasted-votes");
const totalVotersInput = document.getElementById("total-voters");
const updateVotersBtn = document.getElementById("update-voters-btn");
const adminMessageElement = document.getElementById("admin-message");
const votingDataElement = document.getElementById("voting-data");
const resetVotesBtn = document.getElementById("reset-votes-btn");
const resetMessageElement = document.getElementById("reset-message");
const resetVotersServerBtn = document.getElementById("reset-voters-server-btn");
const resetAllServerBtn = document.getElementById("reset-all-server-btn");
const resetNewTotalInput = document.getElementById("reset-new-total");
const candidate1NameInput = document.getElementById("candidate1-name");
const candidate1ImgInput = document.getElementById("candidate1-img");
const candidate1Preview = document.getElementById("candidate1-preview");
const candidate2NameInput = document.getElementById("candidate2-name");
const candidate2ImgInput = document.getElementById("candidate2-img");
const candidate2Preview = document.getElementById("candidate2-preview");
const candidate3NameInput = document.getElementById("candidate3-name");
const candidate3ImgInput = document.getElementById("candidate3-img");
const candidate3Preview = document.getElementById("candidate3-preview");
const saveCandidatesBtn = document.getElementById("save-candidates-btn");
const resetCandidatesPreviewBtn = document.getElementById(
  "reset-candidates-preview"
);
const candidatesMessage = document.getElementById("candidates-message");

// Check authentication state and initialize Firebase listeners
auth.onAuthStateChanged((user) => {
  if (user) {
    // User is signed in
    userEmailElement.textContent = user.email;
    initializeAdminFirebaseListeners();
    // Also apply any local-only candidate overrides to inputs immediately
    applyLocalCandidatesToInputs();
  } else {
    // User is signed out, redirect to login page
    window.location.href = "login.html";
  }
});

function initializeAdminFirebaseListeners() {
  // Listen for changes to the 'votes' data
  votesRef.on(
    "value",
    (snapshot) => {
      const data = snapshot.val();
      if (data) {
        // Calculate total votes and find leading candidate
        let totalVotes = 0;
        let leadingCandidate = "";
        let maxVotes = 0;

        // Build a list of candidates and their vote counts
        let html = "<ul>";
        for (const candidate in data) {
          // Map candidate names - specifically for Candidate 1
          let displayName = candidate;
          if (candidate === "Candidate 1") {
            displayName = "Congress";
          }

          const votes = data[candidate];
          totalVotes += votes;

          // Check if this is the leading candidate
          if (votes > maxVotes) {
            maxVotes = votes;
            leadingCandidate = displayName;
          }

          html += `<li><strong>${displayName}:</strong> ${votes} vote${
            votes !== 1 ? "s" : ""
          }</li>`;
        }
        html += "</ul>";

        // Update the DOM
        votingDataElement.innerHTML = html;
        totalVotesElement.textContent = totalVotes;
        leadingCandidateElement.textContent =
          leadingCandidate + ` (${maxVotes} votes)`;
      } else {
        votingDataElement.textContent = "No voting data available yet.";
        totalVotesElement.textContent = "0";
        leadingCandidateElement.textContent = "None";
      }
    },
    (errorObject) => {
      console.error("Error reading votes:", errorObject.code);
      votingDataElement.textContent = "Error loading data.";
    }
  );

  // Listen for changes to the total voters count
  totalVotersRef.on(
    "value",
    (snapshot) => {
      const totalRegisteredVoters = snapshot.val() || 0;

      if (totalRegisteredVotersElement) {
        totalRegisteredVotersElement.textContent = totalRegisteredVoters;
      }

      // Calculate uncasted votes based on total votes cast
      votesRef.once("value").then((votesSnapshot) => {
        const votesData = votesSnapshot.val() || {};
        let totalVotesCast = 0;

        // Sum up all candidate votes
        Object.values(votesData).forEach((votes) => {
          totalVotesCast += votes;
        });

        const uncastedVotes = totalRegisteredVoters - totalVotesCast;

        // Update the uncast votes element
        if (uncastedVotesElement) {
          uncastedVotesElement.textContent =
            uncastedVotes > 0 ? uncastedVotes : 0;
        }
      });
    },
    (errorObject) => {
      console.error("Error reading total voters:", errorObject.code);
      if (totalRegisteredVotersElement) {
        totalRegisteredVotersElement.textContent = "0";
      }
      if (uncastedVotesElement) {
        uncastedVotesElement.textContent = "0";
      }
    }
  );

  // Listen for candidate metadata (names and images)
  candidatesRef.on(
    "value",
    (snapshot) => {
      const data = snapshot.val() || {};

      // Populate admin inputs with current values
      // Load any local-only overrides from localStorage
      const localOverrides = getLocalCandidates();

      // prefer local override when it has non-empty values, otherwise fall back
      const raw1 = localOverrides?.candidate1 || {};
      const raw2 = localOverrides?.candidate2 || {};
      const raw3 = localOverrides?.candidate3 || {};

      const c1 = {
        name:
          raw1.name && raw1.name.length
            ? raw1.name
            : data.candidate1?.name || "Candidate 1",
        img:
          raw1.img && raw1.img.length ? raw1.img : data.candidate1?.img || "",
      };
      const c2 = {
        name:
          raw2.name && raw2.name.length
            ? raw2.name
            : data.candidate2?.name || "Candidate 2",
        img:
          raw2.img && raw2.img.length ? raw2.img : data.candidate2?.img || "",
      };
      const c3 = {
        name:
          raw3.name && raw3.name.length
            ? raw3.name
            : data.candidate3?.name || "Candidate 3",
        img:
          raw3.img && raw3.img.length ? raw3.img : data.candidate3?.img || "",
      };

      if (candidate1NameInput) candidate1NameInput.value = c1.name;
      if (candidate1ImgInput) candidate1ImgInput.value = c1.img;
      if (candidate2NameInput) candidate2NameInput.value = c2.name;
      if (candidate2ImgInput) candidate2ImgInput.value = c2.img;
      if (candidate3NameInput) candidate3NameInput.value = c3.name;
      if (candidate3ImgInput) candidate3ImgInput.value = c3.img;

      // Update previews (use local overrides when present)
      updateImagePreview(candidate1Preview, c1.img || null);
      updateImagePreview(candidate2Preview, c2.img || null);
      updateImagePreview(candidate3Preview, c3.img || null);
    },
    (error) => {
      console.error("Error reading candidates:", error);
    }
  );
}

// Apply local-only candidate overrides (if any) to the Manage Candidates inputs
function applyLocalCandidatesToInputs() {
  const local = getLocalCandidates();
  if (!local) return;

  const c1 = local.candidate1 || {};
  const c2 = local.candidate2 || {};
  const c3 = local.candidate3 || {};

  if (candidate1NameInput)
    candidate1NameInput.value =
      c1.name || candidate1NameInput.value || "Candidate 1";
  if (candidate1ImgInput)
    candidate1ImgInput.value = c1.img || candidate1ImgInput.value || "";
  if (candidate2NameInput)
    candidate2NameInput.value =
      c2.name || candidate2NameInput.value || "Candidate 2";
  if (candidate2ImgInput)
    candidate2ImgInput.value = c2.img || candidate2ImgInput.value || "";
  if (candidate3NameInput)
    candidate3NameInput.value =
      c3.name || candidate3NameInput.value || "Candidate 3";
  if (candidate3ImgInput)
    candidate3ImgInput.value = c3.img || candidate3ImgInput.value || "";

  // Update image previews from local values
  updateImagePreview(candidate1Preview, c1.img || null);
  updateImagePreview(candidate2Preview, c2.img || null);
  updateImagePreview(candidate3Preview, c3.img || null);
}

function updateImagePreview(container, url) {
  if (!container) return;
  container.innerHTML = "";
    try {
      const response = await fetch("https://us-central1-voting-machine-60e46.cloudfunctions.net/resetVotes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": "YOUR_STRONG_SECRET" // Replace with your actual secret
        },
        body: JSON.stringify({ action: "votes" })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `HTTP ${response.status}`);
      }

      const result = await response.json();
      if (result.ok) {
        resetMessageElement.textContent = "✅ All votes have been successfully reset to 0!";
        resetMessageElement.className = "message success-message";
      } else {
        throw new Error(result.error || "Unknown error");
      }
    } catch (error) {
      // Show the raw error message so we can debug server errors (temporarily)
      resetMessageElement.textContent = "❌ Error resetting votes: " + error.message;
      resetMessageElement.className = "message error-message";
    }
    })
    .catch((error) => {
      console.error("Logout error:", error);
    });
});

// Update total voters count
updateVotersBtn.addEventListener("click", async () => {
  const newTotal = parseInt(totalVotersInput.value, 10);
  if (!isNaN(newTotal) && newTotal > 0) {
    adminMessageElement.textContent =
      "Updating total registered voters and reconciling voters...";
    adminMessageElement.className = "message";
    try {
      const response = await fetch(
        "https://us-central1-voting-machine-60e46.cloudfunctions.net/resetVotes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-secret": "YOUR_STRONG_SECRET", // Replace with your actual secret
          },
          body: JSON.stringify({ action: "all", newTotal }),
        }
      );

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `HTTP ${response.status}`);
      }

      const result = await response.json();
      if (result.ok) {
        adminMessageElement.textContent = `✅ Total registered voters updated and voters reconciled successfully! Total registered voters: ${newTotal}`;
        adminMessageElement.className = "message success-message";
        totalVotersInput.value = "";
      } else {
        throw new Error(result.error || "Unknown error");
      }
    } catch (error) {
      adminMessageElement.textContent =
        "❌ Error updating total registered voters: " + error.message;
      adminMessageElement.className = "message error-message";
    }
  } else {
    adminMessageElement.textContent =
      "Please enter a valid number of registered voters (minimum 1).";
    adminMessageElement.className = "message error-message";
  }
});

// Save candidates metadata (names and image URLs)
saveCandidatesBtn.addEventListener("click", () => {
  const newCandidates = {
    candidate1: {
      name: candidate1NameInput?.value || "Candidate 1",
      img: candidate1ImgInput?.value || "",
    },
    candidate2: {
      name: candidate2NameInput?.value || "Candidate 2",
      img: candidate2ImgInput?.value || "",
    },
    candidate3: {
      name: candidate3NameInput?.value || "Candidate 3",
      img: candidate3ImgInput?.value || "",
    },
  };

  // Save locally only (do not write to server)
  candidatesMessage.textContent = "Saving candidates locally...";
  candidatesMessage.className = "message";

  try {
    setLocalCandidates(newCandidates);
    // Update previews immediately
    updateImagePreview(candidate1Preview, newCandidates.candidate1.img);
    updateImagePreview(candidate2Preview, newCandidates.candidate2.img);
    updateImagePreview(candidate3Preview, newCandidates.candidate3.img);

    candidatesMessage.textContent =
      "Candidates saved locally (not pushed to server).";
    candidatesMessage.className = "message success-message";
  } catch (err) {
    console.error("Error saving candidates locally:", err);
    candidatesMessage.textContent = "❌ Error saving candidates locally.";
    candidatesMessage.className = "message error-message";
  }
});

resetCandidatesPreviewBtn.addEventListener("click", () => {
  updateImagePreview(candidate1Preview, null);
  updateImagePreview(candidate2Preview, null);
  updateImagePreview(candidate3Preview, null);
  if (candidate1ImgInput) candidate1ImgInput.value = "";
  if (candidate2ImgInput) candidate2ImgInput.value = "";
  if (candidate3ImgInput) candidate3ImgInput.value = "";
  // Clear local preview overrides as well
  clearLocalCandidates();
});

// Local storage helpers for candidate previews (local-only edits)
function getLocalCandidates() {
  try {
    const raw = localStorage.getItem("localCandidates");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Error reading localCandidates from localStorage:", e);
    return null;
  }
}

function setLocalCandidates(obj) {
  try {
    localStorage.setItem("localCandidates", JSON.stringify(obj));
  } catch (e) {
    console.error("Error saving localCandidates to localStorage:", e);
    throw e;
  }
}

function clearLocalCandidates() {
  try {
    localStorage.removeItem("localCandidates");
  } catch (e) {
    console.error("Error clearing localCandidates from localStorage:", e);
  }
}

// Reset all votes functionality
resetVotesBtn.addEventListener("click", async () => {
  const confirmed = confirm(
    "⚠️ WARNING: This will permanently reset all candidate votes to 0. This action cannot be undone. Are you sure you want to continue?"
  );
  if (!confirmed) return;

  resetMessageElement.textContent = "Resetting all votes...";
  resetMessageElement.className = "message";

  try {
    const response = await fetch(
      "https://us-central1-voting-machine-60e46.cloudfunctions.net/resetVotes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": "YOUR_STRONG_SECRET", // Replace with your actual secret
        },
        body: JSON.stringify({ action: "votes" }),
      }
    );

    if (!response.ok) {
      // read raw text for debugging server errors
      const text = await response.text();
      throw new Error(text || `HTTP ${response.status}`);
    }

    const result = await response.json();
    if (result.ok) {
      resetMessageElement.textContent =
        "✅ All votes have been successfully reset to 0!";
      resetMessageElement.className = "message success-message";
    } else {
      throw new Error(result.error || "Unknown error");
    }
  } catch (error) {
    resetMessageElement.textContent =
      "❌ Error resetting votes: " + error.message;
    resetMessageElement.className = "message error-message";
  }
});

// Show server-side command to reset voters (cannot be done client-side due to rules)
if (resetVotersServerBtn) {
  resetVotersServerBtn.addEventListener("click", () => {
    const cmd = `node reset-votes.js ./serviceAccountKey.json voters`;
    resetMessageElement.innerHTML = `Run this command on a secure server or local machine with your service account:\n<pre>${cmd}</pre>`;
    resetMessageElement.className = "message";
  });
}

// Show server-side command to reset all (votes + voters) and optionally set total
if (resetAllServerBtn) {
  resetAllServerBtn.addEventListener("click", () => {
    const newTotal = resetNewTotalInput?.value?.trim();
    const cmd = newTotal
      ? `node reset-votes.js ./serviceAccountKey.json all ${newTotal}`
      : `node reset-votes.js ./serviceAccountKey.json all`;
    resetMessageElement.innerHTML = `Run this command on a secure server or local machine with your service account (creates backups):\n<pre>${cmd}</pre>`;
    resetMessageElement.className = "message";
  });
}
