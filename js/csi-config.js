/* =====================================================================
   CSI Wildlife: sign-in and progress tracking settings
   Fill this in after creating your Firebase project (see FIREBASE-SETUP.md).
   While "apiKey" is empty, sign-in is switched off and the site works
   exactly as before, with no tracking.
   ===================================================================== */
window.CSI_CONFIG = {

  // 1. Paste the values from Firebase: Project settings -> Your apps -> Web app -> Config
  firebase: {
    apiKey: "AIzaSyCVRPE_1Jk4kJk5Fe4Kra4p5BPJPx0Zd7U",
    authDomain: "csi-wildlife.firebaseapp.com",
    projectId: "csi-wildlife",
    storageBucket: "csi-wildlife.firebasestorage.app",
    messagingSenderId: "445086007585",
    appId: "1:445086007585:web:0e68c8b2100a4555f47e60"
  },

  // 2. How students sign in: "google" (school Google account) and/or "password"
  //    (email and a password they choose). The first one listed is the main button.
  signInMethods: ["google"],

  // 3. Only allow these email domains (e.g. ["students.myschool.org"]).
  //    Leave empty [] to allow any account.
  allowedEmailDomains: [],

  // 4. Class periods students choose from the first time they sign in.
  //    Leave empty [] to skip that question.
  classPeriods: ["Period 1", "Period 2", "Period 3", "Period 4", "Period 5", "Period 6", "Period 7", "Period 8"],

  // 5. Must students sign in before using the site?
  requireLogin: true,

  // 6. Teacher dashboard: answers given faster than this many seconds apart
  //    count as "rapid clicking" when looking for guessing.
  rapidSeconds: 10
};
