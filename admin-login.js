(function () {
  "use strict";

  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var fallbackBanner = document.getElementById("fallback-banner");
  var submitBtn = loginForm.querySelector("button[type='submit']");

  function setMessage(el, message) {
    if (!message) { el.classList.add("hidden"); el.textContent = ""; return; }
    el.textContent = message;
    el.classList.remove("hidden");
  }

  function request(path, options) {
    return fetch(path, Object.assign({ credentials: "same-origin" }, options)).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || ("Request failed (" + res.status + ")"));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  request("/api/session").then(function (session) {
    if (session.authenticated) {
      window.location.replace("/admin");
    } else if (session.usingFallbackPassword) {
      fallbackBanner.classList.remove("hidden");
    }
  }).catch(function () { /* stay on the login form */ });

  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(loginError, null);
    submitBtn.disabled = true;
    request("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: document.getElementById("login-password").value }),
    }).then(function () {
      loginForm.reset();
      window.location.replace("/admin");
    }).catch(function (err) {
      setMessage(loginError, err.message);
      submitBtn.disabled = false;
    });
  });
})();
