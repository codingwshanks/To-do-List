/*
  ============================================================
  FIREBASE CONFIG - Phase 4: User Authentication + Cloud Sync
  ============================================================

  This app ships with Firebase support wired up in script.js,
  but it is INACTIVE until you connect your own Firebase project.
  A real cloud sync feature needs real credentials that only
  you (the app owner) can generate - they can't be filled in
  for you.

  SETUP STEPS:
  1. Go to https://console.firebase.google.com and create a project.
  2. In Project settings > General, add a "Web app" and copy the
     config object shown there.
  3. Paste the values below, replacing the placeholders.
  4. In the Firebase console, enable:
       - Authentication > Sign-in method > Email/Password (or Google)
       - Firestore Database (start in test mode for development)
  5. Add these two script tags to index.html, just ABOVE the line
     that loads this file:

     <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
     <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js"></script>
     <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js"></script>

  6. Set FIREBASE_ENABLED to true below.

  Once enabled, script.js will:
    - Let a user sign in / sign up with the "Sign In" button
    - Push tasks to Firestore under /users/{uid}/tasks on every save
    - Pull tasks from Firestore on load, so the same account sees
      the same list on any device ("Sync Now" button)

  Until then, the app runs fully offline using localStorage only,
  and the Cloud Sync section will show "Not connected".
  ============================================================
*/

const FIREBASE_ENABLED = false;

const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;

if (FIREBASE_ENABLED && typeof firebase !== "undefined") {
    firebaseApp = firebase.initializeApp(firebaseConfig);
    firebaseAuth = firebase.auth();
    firebaseDb = firebase.firestore();
}
