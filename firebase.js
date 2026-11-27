
import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBfHEDqDakQ5sNzS7cYKFWxDSHX3xA_XDU",
    authDomain: "codecraft-project-manager.firebaseapp.com",
    projectId: "codecraft-project-manager",
    storageBucket: "codecraft-project-manager.firebasestorage.app",
    messagingSenderId: "663812541869",
    appId: "1:663812541869:web:1a9ded80482220d29f2524",
    measurementId: "G-DEJ3WZSH5R"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
