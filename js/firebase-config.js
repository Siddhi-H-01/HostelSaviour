// Firebase configuration and initialization for HostelSaviour
// Uses Firebase JS SDK v11 (modular) via CDN ES modules

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics.js";

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: "AIzaSyAJcwBIZl2xeLmZ24MT5wjU9uUHO_PM6Tg",
  authDomain: "hostelsaviour.firebaseapp.com",
  projectId: "hostelsaviour",
  storageBucket: "hostelsaviour.firebasestorage.app",
  messagingSenderId: "324013084091",
  appId: "1:324013084091:web:d31409d79fde3e8289889e",
  measurementId: "G-DJNJCZNZ2H"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Initialize Analytics only in supported browser environments
export let analytics = null;
isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch((error) => {
    console.warn("Firebase Analytics not initialized:", error);
  });
