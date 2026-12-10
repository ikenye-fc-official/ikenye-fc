(function () {
  "use strict";

  var POLL_MS = 2500;

  var authView = document.getElementById("auth-view");
  var chatView = document.getElementById("chat-view");
  var loginForm = document.getElementById("login-form");
  var registerForm = document.getElementById("register-form");
  var loginError = document.getElementById("login-error");
  var registerError = document.getElementById("register-error");
  var messagesEl = document.getElementById("chat-messages");
  var chatForm = document.getElementById("chat-form");
  var chatInput = document.getElementById("chat-input");
  var chatError = document.getElementById("chat-error");
  var chatWho = document.getElementById("chat-who");
  var logoutBtn = document.getElementById("chat-logout");
  var announceBox = document.getElementById("announce-box");
  var announceInput = document.getElementById("announce-input");
  var announceSend = document.getElementById("announce-send");
  var announceError = document.getElementById("announce-error");

  var state = { user: null, admin: false, lastId: 0, pollTimer: null, sending: false };
  var seenIds = {};

  function show(el) { el.classList.remove("hidden"); }
  function hide(el) { el.classList.add("hidden"); }

  function setMessage(el, message) {
    if (!message) { hide(el); el.textContent = ""; return; }
    el.textContent = message;
    show(el);
  }

  function esc(value) {
    var div = document.createElement("div");
    div.textContent = value == null ? "" : String(value);
    return div.innerHTML;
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

  var ROLE_LABELS = { player: "Player", coach: "Coach", admin: "Admin" };

  /* ---------- Auth views ---------- */

  function showAuth() {
    stopPolling();
    state.user = null;
    hide(chatView);
    show(authView);
  }

  function showChat(user, admin) {
    state.user = user;
    state.admin = admin;
    hide(authView);
    show(chatView);

    var who = user
      ? esc(user.displayName) + ' <span class="who-role">' + esc(ROLE_LABELS[user.role] || user.role) + "</span>"
      : 'Club Admin <span class="who-role">Admin</span>';
    chatWho.innerHTML = who;

    var canAnnounce = admin || (user && (user.role === "coach" || user.role === "admin"));
    if (canAnnounce) show(announceBox); else hide(announceBox);

    chatInput.disabled = !user;
    chatInput.placeholder = user
      ? "Discuss matches, training, team news\u2026"
      : "Viewing as club admin \u2014 sign in with a player account to chat";

    messagesEl.innerHTML = '<div class="chat-day">Loading messages&hellip;</div>';
    messagesEl.setAttribute("aria-busy", "true");
    lastId = 0;
    lastRenderedDate = null;
    seenIds = {};
  }

  /* ---------- Rendering ---------- */

  var lastId = 0;

  function formatTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function formatDay(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var today = new Date();
    var yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    var same = function (a, b) {
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    };
    if (same(d, today)) return "Today";
    if (same(d, yesterday)) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "short", year: "numeric", month: "short", day: "numeric" });
  }

  function nearBottom() {
    return messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 120;
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function messageHtml(msg) {
    var own = state.user && msg.userId === state.user.id;
    var roleLabel = ROLE_LABELS[msg.authorRole] || msg.authorRole;
    var head =
      '<div class="msg-head">' +
      '<span class="msg-name">' + esc(msg.authorName) + "</span>" +
      '<span class="msg-role ' + esc(msg.authorRole) + '">' + esc(roleLabel) + "</span>" +
      '<span class="msg-time">' + esc(formatTime(msg.createdAt)) + "</span>" +
      "</div>";
    var deleteBtn = state.admin && !own
      ? '<button type="button" class="msg-delete" data-id="' + msg.id + '" title="Delete message" aria-label="Delete message">&times;</button>'
      : "";
    var tag = msg.kind === "announcement" ? '<span class="msg-announce-tag">Official Announcement</span><br>' : "";
    return (
      '<article class="msg ' + (msg.kind === "announcement" ? "announcement" : own ? "self" : "other") + '" data-id="' + msg.id + '">' +
      deleteBtn +
      (msg.kind === "announcement" ? tag + head : head) +
      '<div class="msg-body">' + esc(msg.body) + "</div>" +
      "</article>"
    );
  }

  function renderMessages(msgs, append) {
    if (!append) messagesEl.innerHTML = "";
    if (msgs.length === 0 && !append && lastId === 0) {
      messagesEl.innerHTML =
        '<div class="chat-day">No messages yet \u2014 say hello to the squad!</div>';
      return;
    }
    var html = "";
    var prev = append ? lastRenderedDate : null;
    msgs.forEach(function (msg) {
      if (seenIds[msg.id]) return;
      seenIds[msg.id] = true;
      var day = formatDay(msg.createdAt);
      if (day && day !== prev) {
        html += '<div class="chat-day">' + esc(day) + "</div>";
        prev = day;
      }
      html += messageHtml(msg);
      if (msg.id > lastId) lastId = msg.id;
    });
    lastRenderedDate = prev;
    if (html) {
      var stick = nearBottom() || !append;
      messagesEl.insertAdjacentHTML("beforeend", html);
      if (stick) scrollToBottom();
    }
    messagesEl.removeAttribute("aria-busy");
  }

  var lastRenderedDate = null;

  /* ---------- Polling ---------- */

  function fetchMessages() {
    var url = lastId ? "/api/chat/messages?since=" + lastId : "/api/chat/messages";
    return request(url).then(function (data) {
      renderMessages(data.messages || [], lastId > 0);
    });
  }

  function pollTick() {
    fetchMessages().catch(function (err) {
      if (err.status === 401) showAuth();
    });
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(pollTick, POLL_MS);
  }

  function stopPolling() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = null;
  }

  /* ---------- Send message ---------- */

  chatForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = chatInput.value.trim();
    if (!text || state.sending) return;
    state.sending = true;
    setMessage(chatError, null);
    request("/api/chat/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: text }),
    }).then(function (data) {
      chatInput.value = "";
      if (data.message) renderMessages([data.message], true);
    }).catch(function (err) {
      if (err.status === 401) { showAuth(); return; }
      setMessage(chatError, err.message);
    }).finally(function () {
      state.sending = false;
      chatInput.focus();
    });
  });

  /* ---------- Announcements ---------- */

  announceSend.addEventListener("click", function () {
    var text = announceInput.value.trim();
    if (!text) return;
    announceSend.disabled = true;
    setMessage(announceError, null);
    request("/api/chat/announcements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: text }),
    }).then(function (data) {
      announceInput.value = "";
      if (data.message) renderMessages([data.message], true);
    }).catch(function (err) {
      if (err.status === 401) { showAuth(); return; }
      setMessage(announceError, err.message);
    }).finally(function () {
      announceSend.disabled = false;
    });
  });

  /* ---------- Delete message (admin) ---------- */

  messagesEl.addEventListener("click", function (event) {
    var button = event.target.closest("button.msg-delete");
    if (!button) return;
    var id = Number(button.getAttribute("data-id"));
    if (!window.confirm("Delete this message? This cannot be undone.")) return;
    request("/api/chat/messages/" + id, { method: "DELETE" }).then(function () {
      var el = messagesEl.querySelector('.msg[data-id="' + id + '"]');
      if (el) el.remove();
      delete seenIds[id];
    }).catch(function (err) {
      if (err.status === 401) showAuth();
    });
  });

  /* ---------- Auth forms ---------- */

  document.querySelectorAll(".auth-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".auth-tab").forEach(function (t) { t.classList.remove("is-active"); });
      tab.classList.add("is-active");
      var isLogin = tab.getAttribute("data-view") === "login";
      loginForm.classList.toggle("hidden", !isLogin);
      registerForm.classList.toggle("hidden", isLogin);
    });
  });

  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(loginError, null);
    request("/api/chat/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("login-username").value,
        password: document.getElementById("login-password").value,
      }),
    }).then(function (data) {
      loginForm.reset();
      showChat(data.user, false);
      return fetchMessages();
    }).then(function () {
      startPolling();
    }).catch(function (err) {
      setMessage(loginError, err.message);
    });
  });

  registerForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(registerError, null);
    request("/api/chat/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("reg-username").value,
        displayName: document.getElementById("reg-display").value,
        password: document.getElementById("reg-password").value,
      }),
    }).then(function (data) {
      registerForm.reset();
      showChat(data.user, false);
      return fetchMessages();
    }).then(function () {
      startPolling();
    }).catch(function (err) {
      setMessage(registerError, err.message);
    });
  });

  logoutBtn.addEventListener("click", function () {
    request("/api/chat/logout", { method: "POST" }).then(showAuth).catch(showAuth);
  });

  /* ---------- Boot ---------- */

  request("/api/chat/session").then(function (session) {
    if (session.user || session.admin) {
      showChat(session.user, session.admin);
      return fetchMessages();
    }
    showAuth();
    return null;
  }).then(function (started) {
    if (started !== null) startPolling();
  }).catch(function () {
    setMessage(loginError, "Could not reach the Team Chat. Please refresh the page.");
    showAuth();
  });
})();
