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

// Get Firebase references
const votesRef = database.ref("votes");
const totalVotersRef = database.ref("totalVoters");
const candidatesRef = database.ref("candidates");

// Select the HTML elements
const votingDataElement = document.getElementById("voting-data");
const userEmailElement = document.getElementById("user-email");
const logoutBtn = document.getElementById("logout-btn");
const totalVotesElement = document.getElementById("total-votes");
const leadingCandidateElement = document.getElementById("leading-candidate");
const totalRegisteredVotersElement = document.getElementById(
  "total-registered-voters"
);
const uncastedVotesElement = document.getElementById("uncasted-votes");

// Check authentication state and initialize Firebase listeners
auth.onAuthStateChanged((user) => {
  if (user) {
    // User is signed in
    userEmailElement.textContent = user.email;
    initializeFirebaseListeners();
  } else {
    // User is signed out, redirect to login page
    window.location.href = "login.html";
  }
});

function initializeFirebaseListeners() {
  // Cache for candidate metadata (names, images)
  let candidatesCache = {};
  // local-only overrides stored in localStorage by the admin panel
  let localCandidates = null;

  function getLocalCandidates() {
    try {
      const raw = localStorage.getItem("localCandidates");
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error("Error reading localCandidates from localStorage:", e);
      return null;
    }
  }

  // initialize local overrides
  localCandidates = getLocalCandidates();

  // keep local overrides in sync across tabs
  window.addEventListener("storage", (ev) => {
    if (ev.key === "localCandidates") {
      localCandidates = getLocalCandidates();
    }
  });

  // Keep candidates metadata up-to-date
  candidatesRef.on("value", (snap) => {
    candidatesCache = snap.val() || {};
    // reload local overrides in case admin changed them in the admin panel
    localCandidates = getLocalCandidates();
  });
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
          const votes = data[candidate];
          totalVotes += votes;

          // Use local override first (if present), then server metadata
          const meta = candidatesCache[candidate] || {};
          const localMeta =
            (localCandidates && localCandidates[candidate]) || {};
          const displayName = localMeta.name || meta.name || candidate;
          const imgUrl = localMeta.img || meta.img || null;

          // Check if this is the leading candidate
          if (votes > maxVotes) {
            maxVotes = votes;
            leadingCandidate = displayName;
          }

          // Build list item with optional logo
          if (imgUrl) {
            html += `<li class="candidate-item"><div class="candidate-left"><img class="candidate-logo" src="${imgUrl}" alt="${displayName} logo"/><strong>${displayName}:</strong></div><div>${votes} vote${
              votes !== 1 ? "s" : ""
            }</div></li>`;
          } else {
            html += `<li><strong>${displayName}:</strong> ${votes} vote${
              votes !== 1 ? "s" : ""
            }</li>`;
          }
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
      console.error("The read failed:", errorObject.code);
      votingDataElement.textContent = "Error loading data.";
    }
  );
  // Listen for changes to the 'totalVoters' data
  totalVotersRef.on(
    "value",
    (snapshot) => {
      const totalRegisteredVoters = snapshot.val() || 0;

      // Update the total registered voters display
      if (totalRegisteredVotersElement) {
        totalRegisteredVotersElement.textContent = totalRegisteredVoters;
      }

      // Get the total votes cast to calculate uncasted votes
      votesRef.once("value").then((votesSnapshot) => {
        const votesData = votesSnapshot.val() || {};
        let totalVotesCast = 0;

        // Sum up all candidate votes
        Object.values(votesData).forEach((votes) => {
          totalVotesCast += votes;
        });

        const uncastedVotes = totalRegisteredVoters - totalVotesCast;

        // Update the uncasted votes display
        if (uncastedVotesElement) {
          uncastedVotesElement.textContent =
            uncastedVotes > 0 ? uncastedVotes : 0;
        }
      });
    },
    (errorObject) => {
      console.error("Error reading total voters:", errorObject.code);
      if (totalRegisteredVotersElement)
        totalRegisteredVotersElement.textContent = "0";
      if (uncastedVotesElement) uncastedVotesElement.textContent = "0";
    }
  );
}

// Logout functionality
logoutBtn.addEventListener("click", () => {
  auth
    .signOut()
    .then(() => {
      // Sign-out successful, redirect to login
      window.location.href = "login.html";
    })
    .catch((error) => {
      console.error("Logout error:", error);
    });
});
