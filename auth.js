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
const auth = firebase.auth();

// DOM elements
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("login-btn");
const registerBtn = document.getElementById("register-btn");
const loginError = document.getElementById("login-error");

// Login function
loginBtn.addEventListener("click", () => {
  const email = emailInput.value;
  const password = passwordInput.value;

  if (!email || !password) {
    loginError.textContent = "Please enter both email and password";
    return;
  }

  loginError.textContent = "";

  auth
    .signInWithEmailAndPassword(email, password)
    .then((userCredential) => {
      // Successful login, redirect to index.html
      window.location.href = "index.html";
    })
    .catch((error) => {
      // Handle errors
      const errorMessage = error.message;
      loginError.textContent = errorMessage;
      console.error("Login error:", error);
    });
});

// Register function
registerBtn.addEventListener("click", () => {
  const email = emailInput.value;
  const password = passwordInput.value;

  if (!email || !password) {
    loginError.textContent = "Please enter both email and password";
    return;
  }

  if (password.length < 6) {
    loginError.textContent = "Password should be at least 6 characters";
    return;
  }

  loginError.textContent = "";

  auth
    .createUserWithEmailAndPassword(email, password)
    .then((userCredential) => {
      // Successful registration, redirect to index.html
      window.location.href = "index.html";
    })
    .catch((error) => {
      // Handle errors
      const errorMessage = error.message;
      loginError.textContent = errorMessage;
      console.error("Registration error:", error);
    });
});

// Check if user is already logged in
auth.onAuthStateChanged((user) => {
  if (user) {
    // User is signed in, redirect to index.html if on login page
    if (window.location.pathname.includes("login.html")) {
      window.location.href = "index.html";
    }
  }
});
