
import { auth } from "./firebase.js";

import {
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const loginForm = document.getElementById("loginForm");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");

const errorMessage = document.getElementById("errorMessage");
const loginButton = document.getElementById("loginButton");
const buttonText = document.getElementById("buttonText");

const togglePassword = document.getElementById("togglePassword");
const eyeIcon = document.getElementById("eyeIcon");

// Show / hide password
togglePassword.addEventListener("click", () => {
    const isPassword = passwordInput.type === "password";

    passwordInput.type = isPassword ? "text" : "password";
    eyeIcon.textContent = isPassword ? "Hide" : "Show";
});

// Firebase login
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = usernameInput.value.trim();
    const password = passwordInput.value;

    errorMessage.textContent = "";
    loginButton.disabled = true;
    buttonText.textContent = "Signing in...";

    try {
        await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        buttonText.textContent = "Welcome to CodeCraft!";

        window.location.href = "dashboard.html";

    } catch (error) {

        console.error("Login error:", error);

        errorMessage.textContent =
            "Login failed. Please check your email and password.";

        passwordInput.value = "";
        loginButton.disabled = false;
        buttonText.textContent = "Sign In";
    }
});
