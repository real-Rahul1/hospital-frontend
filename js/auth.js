const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const tabs = document.querySelectorAll(".auth-tab");
const errorBox = document.getElementById("auth-error");

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearError() {
  errorBox.classList.add("hidden");
}

// If already signed in, skip straight to the dashboard.
if (localStorage.getItem("ambutrack_token")) {
  window.location.href = "dashboard.html";
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    clearError();

    if (tab.dataset.tab === "login") {
      loginForm.classList.remove("hidden");
      registerForm.classList.add("hidden");
    } else {
      registerForm.classList.remove("hidden");
      loginForm.classList.add("hidden");
    }
  });
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    const data = await api.post("/hospitals/login", { email, password }, { auth: false });
    localStorage.setItem("ambutrack_token", data.token);
    localStorage.setItem("ambutrack_hospital", JSON.stringify(data.hospital));
    window.location.href = "dashboard.html";
  } catch (err) {
    showError(err.message);
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const certificationId = document.getElementById("reg-cert").value.trim();
  const password = document.getElementById("reg-password").value;

  try {
    await api.post(
      "/hospitals/register",
      { name, email, certificationId: certificationId || undefined, password },
      { auth: false }
    );
    // Registered — log them straight in.
    const data = await api.post("/hospitals/login", { email, password }, { auth: false });
    localStorage.setItem("ambutrack_token", data.token);
    localStorage.setItem("ambutrack_hospital", JSON.stringify(data.hospital));
    window.location.href = "dashboard.html";
  } catch (err) {
    showError(err.message);
  }
});
