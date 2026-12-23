(function () {
  "use strict";

  var AUTH_KEY = "ezhou-treasure-auth-v1";
  var EXPECTED_USER = "ZEISSWH";
  var EXPECTED_PASS = "ZEISSWH";

  var gate = document.getElementById("login-gate");
  var form = document.getElementById("login-form");
  var userEl = document.getElementById("login-user");
  var passEl = document.getElementById("login-pass");
  var errorEl = document.getElementById("login-error");

  if (!gate || !form) return;

  function unlock() {
    try { sessionStorage.setItem(AUTH_KEY, "1"); } catch (e) {}
    document.documentElement.classList.add("is-authenticated");
    gate.classList.add("is-hidden");
    gate.setAttribute("aria-hidden", "true");
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var user = (userEl.value || "").trim();
    var pass = passEl.value || "";
    if (user === EXPECTED_USER && pass === EXPECTED_PASS) {
      errorEl.textContent = "";
      unlock();
    } else {
      errorEl.textContent = "用户名或密码不正确，请重试";
      passEl.value = "";
      passEl.focus();
    }
  });
})();
