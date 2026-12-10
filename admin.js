(function () {
  "use strict";

  var dashboardView = document.getElementById("dashboard-view");
  var fallbackBanner = document.getElementById("fallback-banner");
  var logoutBtn = document.getElementById("logout-btn");

  var playerForm = document.getElementById("player-form");
  var playerFormTitle = document.getElementById("player-form-title");
  var playerIdInput = document.getElementById("player-id");
  var playerName = document.getElementById("player-name");
  var playerJersey = document.getElementById("player-jersey");
  var playerPosition = document.getElementById("player-position");
  var playerPhoto = document.getElementById("player-photo");
  var photoPreview = document.getElementById("photo-preview");
  var playerError = document.getElementById("player-error");
  var playerSuccess = document.getElementById("player-success");
  var playerSaveBtn = document.getElementById("player-save-btn");
  var playerCancelBtn = document.getElementById("player-cancel-btn");
  var adminPlayers = document.getElementById("admin-players");
  var benchEditors = document.getElementById("bench-editors");
  var statPlayers = document.getElementById("stat-players");
  var statCoaches = document.getElementById("stat-coaches");
  var statGallery = document.getElementById("stat-gallery");
  var statNews = document.getElementById("stat-news");
  var statFixtures = document.getElementById("stat-fixtures");
  var statChat = document.getElementById("stat-chat");
  var adminTabs = document.querySelectorAll(".admin-tab");

  var previewUrl = "";

  function show(el) { el.classList.remove("hidden"); }
  function hide(el) { el.classList.add("hidden"); }

  function setMessage(el, message) {
    if (!message) { hide(el); el.textContent = ""; return; }
    el.textContent = message;
    show(el);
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

  /* ---------- Session ---------- */

  function goToLogin() {
    window.location.replace("/admin/login");
  }

  function showDashboard() {
    show(dashboardView);
    loadPlayers();
    loadCoaches();
    loadGallery();
    loadNews();
    loadFixtures();
    loadChatModeration();
  }

  adminTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      adminTabs.forEach(function (t) { t.classList.remove("is-active"); });
      tab.classList.add("is-active");
      document.querySelectorAll(".admin-panel").forEach(function (panel) { hide(panel); });
      show(document.getElementById("panel-" + tab.getAttribute("data-panel")));
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  request("/api/session").then(function (session) {
    if (session.usingFallbackPassword) show(fallbackBanner);
    if (session.authenticated) { showDashboard(); } else { goToLogin(); }
  }).catch(goToLogin);

  logoutBtn.addEventListener("click", function () {
    request("/api/logout", { method: "POST" }).then(goToLogin).catch(goToLogin);
  });

  /* ---------- Photo upload ---------- */

  playerPhoto.addEventListener("change", function () {
    var file = playerPhoto.files && playerPhoto.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage(playerError, "Please choose an image file (JPG, PNG, WebP or GIF).");
      playerPhoto.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage(playerError, "Photo is larger than 5 MB. Please choose a smaller image.");
      playerPhoto.value = "";
      return;
    }
    setMessage(playerError, null);
    var reader = new FileReader();
    reader.onload = function () {
      previewUrl = String(reader.result);
      photoPreview.src = previewUrl;
      show(photoPreview);
    };
    reader.readAsDataURL(file);
  });

  function uploadPhoto() {
    var file = playerPhoto.files && playerPhoto.files[0];
    if (!file) return Promise.resolve(null);
    var body = new FormData();
    body.append("photo", file);
    return request("/api/upload", { method: "POST", body: body });
  }

  /* ---------- Players CRUD ---------- */

  function skeletons(count) {
    var html = "";
    for (var i = 0; i < count; i++) {
      html += '<div class="skeleton-card" aria-hidden="true"><div class="sk-photo" style="width:64px;height:64px;border-radius:8px;"></div></div>';
    }
    return html;
  }

  function loadPlayers() {
    adminPlayers.innerHTML = skeletons(6);
    request("/api/players").then(function (players) {
      statPlayers.textContent = players.length;
      if (players.length === 0) {
        adminPlayers.innerHTML = '<div class="state-message">No players yet. Use the form above to add the first player.</div>';
        return;
      }
      adminPlayers.innerHTML = players.map(function (p) {
        var photo = p.photoUrl || "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#1d5c38"/><text x="32" y="42" font-family="Arial Narrow, sans-serif" font-size="24" font-weight="bold" fill="#e8b64c" text-anchor="middle">' + (p.jerseyNumber || "?") + "</text></svg>"
        );
        return '<article class="admin-player-card" data-id="' + p.id + '">' +
          '<img src="' + photo + '" alt="">' +
          '<div class="ap-info"><h3>' + escapeHtml(p.name) + "</h3>" +
          "<p>No. " + escapeHtml(p.jerseyNumber == null ? "—" : p.jerseyNumber) + " &middot; " + escapeHtml(p.position) + "</p>" +
          '<div class="ap-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="edit">Edit</button>' +
          '<button type="button" class="btn btn-danger" data-action="delete">Delete</button>' +
          "</div></div></article>";
      }).join("");
    }).catch(function (err) {
      adminPlayers.innerHTML = "";
      if (err.status === 401) { goToLogin(); return; }
      var div = document.createElement("div");
      div.className = "state-message";
      div.textContent = err.message;
      adminPlayers.appendChild(div);
    });
  }

  adminPlayers.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var card = button.closest(".admin-player-card");
    var id = Number(card.getAttribute("data-id"));
    if (button.getAttribute("data-action") === "edit") {
      fillPlayerForm(card, id);
    } else {
      deletePlayer(id);
    }
  });

  function fillPlayerForm(card, id) {
    playerIdInput.value = id;
    var name = card.querySelector("h3").textContent;
    var info = card.querySelector(".ap-info p").textContent;
    var numberMatch = info.match(/No\.\s*(\d+)/);
    playerName.value = name;
    playerJersey.value = numberMatch ? numberMatch[1] : "";
    var existing = Array.prototype.find.call(playerPosition.options, function (opt) {
      return info.indexOf(opt.value) !== -1;
    });
    if (existing) playerPosition.value = existing.value;
    photoPreview.removeAttribute("src");
    hide(photoPreview);
    previewUrl = "";
    playerFormTitle.textContent = "Edit Player";
    playerSaveBtn.textContent = "Update Player";
    show(playerCancelBtn);
    playerForm.scrollIntoView({ behavior: "smooth", block: "start" });
    playerName.focus();
  }

  function resetPlayerForm() {
    playerForm.reset();
    playerIdInput.value = "";
    photoPreview.removeAttribute("src");
    hide(photoPreview);
    previewUrl = "";
    playerFormTitle.textContent = "Add Player";
    playerSaveBtn.textContent = "Save Player";
    hide(playerCancelBtn);
    setMessage(playerError, null);
    setMessage(playerSuccess, null);
  }

  playerCancelBtn.addEventListener("click", resetPlayerForm);

  playerForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(playerError, null);
    setMessage(playerSuccess, null);
    playerSaveBtn.disabled = true;

    uploadPhoto()
      .catch(function (err) { throw err; })
      .then(function (upload) {
        var id = playerIdInput.value;
        var payload = {
          name: playerName.value.trim(),
          jerseyNumber: playerJersey.value === "" ? null : Number(playerJersey.value),
          position: playerPosition.value,
        };
        if (upload && upload.url) payload.photoUrl = upload.url;

        return request(id ? "/api/players/" + id : "/api/players", {
          method: id ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }).then(function (saved) {
          resetPlayerForm();
          setMessage(playerSuccess, id ? "Player updated." : "Player added to the squad.");
          loadPlayers();
          return saved;
        });
      })
      .catch(function (err) {
        setMessage(playerError, err.message);
      })
      .finally(function () {
        playerSaveBtn.disabled = false;
      });
  });

  function deletePlayer(id) {
    if (!window.confirm("Delete this player from the squad? This cannot be undone.")) return;
    request("/api/players/" + id, { method: "DELETE" }).then(function () {
      setMessage(playerSuccess, "Player deleted.");
      loadPlayers();
    }).catch(function (err) {
      setMessage(playerError, err.message);
    });
  }

  /* ---------- Coaches ---------- */

  function loadCoaches() {
    benchEditors.innerHTML = '<div class="state-message">Loading technical bench&hellip;</div>';
    request("/api/coaches").then(function (coaches) {
      statCoaches.textContent = coaches.length;
      var roles = [
        { role: "head_coach", title: "Head Coach", existing: findCoach(coaches, "head_coach") },
        { role: "assistant_coach", title: "Assistant Coach", existing: findCoach(coaches, "assistant_coach") },
      ];
      benchEditors.innerHTML = roles.map(function (r) {
        var photo = r.existing && r.existing.photoUrl ? r.existing.photoUrl : placeholderPhoto(r.title);
        return '<div class="bench-editor" data-id="' + (r.existing ? r.existing.id : "") + '" data-role="' + r.role + '">' +
          '<img src="' + photo + '" alt="">' +
          '<div class="be-form"><h3>' + r.title + "</h3>" +
          '<label for="coach-name-' + r.role + '">Name</label>' +
          '<input type="text" id="coach-name-' + r.role + '" maxlength="100" value="' + escapeHtml(r.existing ? r.existing.name : r.title) + '">' +
          '<label for="coach-photo-' + r.role + '">Photo</label>' +
          '<input type="file" id="coach-photo-' + r.role + '" accept="image/*">' +
          '<button type="button" class="btn btn-gold" data-action="save-coach">Save</button>' +
          '<p class="form-error hidden" role="alert"></p>' +
          '<p class="form-success hidden" role="status"></p>' +
          "</div></div>";
      }).join("");
    }).catch(function (err) {
      benchEditors.innerHTML = '<div class="state-message">' + escapeHtml(err.message) + "</div>";
    });
  }

  function findCoach(coaches, role) {
    for (var i = 0; i < coaches.length; i++) {
      if (coaches[i].coachRole === role) return coaches[i];
    }
    return null;
  }

  function placeholderPhoto(label) {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84">' +
      '<rect width="84" height="84" fill="#1d5c38"/>' +
      '<circle cx="42" cy="32" r="13" fill="#123524"/>' +
      '<path d="M17 84 C17 56 67 56 67 84 Z" fill="#123524"/>' +
      "</svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) + "#" + label;
  }

  benchEditors.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action='save-coach']");
    if (!button) return;
    var editor = button.closest(".bench-editor");
    saveCoach(editor, button);
  });

  benchEditors.addEventListener("change", function (event) {
    var input = event.target;
    if (input.type !== "file") return;
    var file = input.files && input.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage(input.closest(".be-form").querySelector(".form-error"), "Please choose an image file.");
      input.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage(input.closest(".be-form").querySelector(".form-error"), "Photo is larger than 5 MB.");
      input.value = "";
    }
  });

  function saveCoach(editor, button) {
    var beForm = editor.querySelector(".be-form");
    var errEl = beForm.querySelector(".form-error");
    var okEl = beForm.querySelector(".form-success");
    setMessage(errEl, null);
    setMessage(okEl, null);
    button.disabled = true;

    var nameInput = editor.querySelector("input[type='text']");
    var fileInput = editor.querySelector("input[type='file']");
    var id = editor.getAttribute("data-id");
    var role = editor.getAttribute("data-role");

    var payload = {
      name: nameInput.value.trim() || (role === "head_coach" ? "Head Coach" : "Assistant Coach"),
      position: role === "head_coach" ? "Head Coach" : "Assistant Coach",
      coachRole: role,
    };

    var prepare = fileInput.files && fileInput.files[0]
      ? request("/api/upload", { method: "POST", body: (function () { var b = new FormData(); b.append("photo", fileInput.files[0]); return b; })() })
      : Promise.resolve(null);

    prepare.then(function (upload) {
      if (upload && upload.url) payload.photoUrl = upload.url;
      return request(id ? "/api/coaches/" + id : "/api/coaches", {
        method: id ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
    }).then(function () {
      setMessage(okEl, "Saved.");
      loadCoaches();
    }).catch(function (err) {
      setMessage(errEl, err.message);
    }).finally(function () {
      button.disabled = false;
    });
  }

  function escapeHtml(value) {
    var div = document.createElement("div");
    div.textContent = value == null ? "" : String(value);
    return div.innerHTML;
  }

  /* ---------- Tabs ---------- */

  /* ---------- Gallery ---------- */

  var galleryForm = document.getElementById("gallery-form");
  var galleryFormTitle = document.getElementById("gallery-form-title");
  var galleryIdInput = document.getElementById("gallery-id");
  var galleryPhotoInput = document.getElementById("gallery-photo");
  var galleryCaption = document.getElementById("gallery-caption");
  var galleryPreview = document.getElementById("gallery-preview");
  var galleryError = document.getElementById("gallery-error");
  var gallerySuccess = document.getElementById("gallery-success");
  var gallerySaveBtn = document.getElementById("gallery-save-btn");
  var galleryCancelBtn = document.getElementById("gallery-cancel-btn");
  var adminGallery = document.getElementById("admin-gallery");

  galleryPhotoInput.addEventListener("change", function () {
    var file = galleryPhotoInput.files && galleryPhotoInput.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage(galleryError, "Please choose an image file (JPG, PNG, WebP or GIF).");
      galleryPhotoInput.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage(galleryError, "Photo is larger than 5 MB. Please choose a smaller image.");
      galleryPhotoInput.value = "";
      return;
    }
    setMessage(galleryError, null);
    var reader = new FileReader();
    reader.onload = function () {
      galleryPreview.src = String(reader.result);
      show(galleryPreview);
    };
    reader.readAsDataURL(file);
  });

  function loadGallery() {
    adminGallery.innerHTML = skeletons(6);
    request("/api/gallery").then(function (photos) {
      statGallery.textContent = photos.length;
      if (photos.length === 0) {
        adminGallery.innerHTML = '<div class="state-message">No photos yet. Use the form above to upload the first photo.</div>';
        return;
      }
      adminGallery.innerHTML = photos.map(function (p) {
        var caption = p.caption ? escapeHtml(p.caption) : '<em>(no caption)</em>';
        return '<article class="admin-photo-card" data-id="' + p.id + '">' +
          '<img src="' + escapeHtml(p.photoUrl) + '" alt="">' +
          '<div class="ap-info"><p>' + caption + "</p>" +
          '<div class="ap-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="edit">Edit caption</button>' +
          '<button type="button" class="btn btn-danger" data-action="delete">Delete</button>' +
          "</div></div></article>";
      }).join("");
    }).catch(function (err) {
      adminGallery.innerHTML = "";
      if (err.status === 401) { goToLogin(); return; }
      var div = document.createElement("div");
      div.className = "state-message";
      div.textContent = err.message;
      adminGallery.appendChild(div);
    });
  }

  function resetGalleryForm() {
    galleryForm.reset();
    galleryIdInput.value = "";
    galleryPreview.removeAttribute("src");
    hide(galleryPreview);
    galleryFormTitle.textContent = "Upload Photo";
    gallerySaveBtn.textContent = "Save Photo";
    hide(galleryCancelBtn);
    setMessage(galleryError, null);
    setMessage(gallerySuccess, null);
  }

  galleryCancelBtn.addEventListener("click", resetGalleryForm);

  adminGallery.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var card = button.closest(".admin-photo-card");
    var id = Number(card.getAttribute("data-id"));
    if (button.getAttribute("data-action") === "edit") {
      var captionText = card.querySelector(".ap-info p").textContent;
      galleryIdInput.value = id;
      galleryCaption.value = captionText === "(no caption)" ? "" : captionText;
      galleryFormTitle.textContent = "Edit Caption";
      gallerySaveBtn.textContent = "Update Caption";
      show(galleryCancelBtn);
      galleryForm.scrollIntoView({ behavior: "smooth", block: "start" });
      galleryCaption.focus();
    } else if (window.confirm("Delete this photo? This cannot be undone.")) {
      request("/api/gallery/" + id, { method: "DELETE" }).then(function () {
        setMessage(gallerySuccess, "Photo deleted.");
        loadGallery();
      }).catch(function (err) { setMessage(galleryError, err.message); });
    }
  });

  galleryForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(galleryError, null);
    setMessage(gallerySuccess, null);
    gallerySaveBtn.disabled = true;

    var id = galleryIdInput.value;
    var finish = function (payload) {
      return request(id ? "/api/gallery/" + id : "/api/gallery", {
        method: id ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }).then(function () {
        resetGalleryForm();
        setMessage(gallerySuccess, id ? "Caption updated." : "Photo added to the gallery.");
        loadGallery();
      });
    };

    var prepare;
    if (id) {
      prepare = Promise.resolve(null);
    } else {
      var file = galleryPhotoInput.files && galleryPhotoInput.files[0];
      if (!file) {
        gallerySaveBtn.disabled = false;
        setMessage(galleryError, "Please choose a photo to upload.");
        return;
      }
      var body = new FormData();
      body.append("photo", file);
      prepare = request("/api/upload", { method: "POST", body: body });
    }

    prepare.then(function (upload) {
      var payload = { caption: galleryCaption.value.trim() };
      if (upload && upload.url) payload.photoUrl = upload.url;
      return finish(payload);
    }).catch(function (err) {
      setMessage(galleryError, err.message);
    }).finally(function () {
      gallerySaveBtn.disabled = false;
    });
  });

  /* ---------- News ---------- */

  var newsForm = document.getElementById("news-form");
  var newsFormTitle = document.getElementById("news-form-title");
  var newsIdInput = document.getElementById("news-id");
  var newsTitle = document.getElementById("news-title");
  var newsBody = document.getElementById("news-body");
  var newsPublished = document.getElementById("news-published");
  var newsError = document.getElementById("news-error");
  var newsSuccess = document.getElementById("news-success");
  var newsSaveBtn = document.getElementById("news-save-btn");
  var newsCancelBtn = document.getElementById("news-cancel-btn");
  var adminNews = document.getElementById("admin-news");

  function formatDate(value) {
    if (!value) return "";
    var d = new Date(value);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function loadNews() {
    adminNews.innerHTML = '<div class="state-message">Loading news&hellip;</div>';
    request("/api/news").then(function (posts) {
      statNews.textContent = posts.length;
      if (posts.length === 0) {
        adminNews.innerHTML = '<div class="state-message">No news yet. Use the form above to create the first article.</div>';
        return;
      }
      adminNews.innerHTML = posts.map(function (post) {
        var status = post.published
          ? '<span class="news-status published">Published</span>'
          : '<span class="news-status draft">Draft</span>';
        var when = post.publishedAt || post.updatedAt || post.createdAt;
        return '<article class="admin-news-item" data-id="' + post.id + '" data-post="' + escapeHtml(JSON.stringify({ title: post.title, body: post.body, published: !!post.published })) + '">' +
          "<header><h3>" + escapeHtml(post.title) + "</h3>" + status + "</header>" +
          "<time>" + escapeHtml(formatDate(when)) + "</time>" +
          "<p>" + escapeHtml(post.body) + "</p>" +
          '<div class="ap-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="edit">Edit</button>' +
          '<button type="button" class="btn btn-ghost" data-action="toggle">' + (post.published ? "Unpublish" : "Publish") + "</button>" +
          '<button type="button" class="btn btn-danger" data-action="delete">Delete</button>' +
          "</div></article>";
      }).join("");
    }).catch(function (err) {
      adminNews.innerHTML = "";
      if (err.status === 401) { goToLogin(); return; }
      var div = document.createElement("div");
      div.className = "state-message";
      div.textContent = err.message;
      adminNews.appendChild(div);
    });
  }

  function resetNewsForm() {
    newsForm.reset();
    newsIdInput.value = "";
    newsFormTitle.textContent = "Create News";
    newsSaveBtn.textContent = "Save News";
    hide(newsCancelBtn);
    setMessage(newsError, null);
    setMessage(newsSuccess, null);
  }

  newsCancelBtn.addEventListener("click", resetNewsForm);

  adminNews.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var item = button.closest(".admin-news-item");
    var id = Number(item.getAttribute("data-id"));
    var data = JSON.parse(item.getAttribute("data-post"));
    var action = button.getAttribute("data-action");

    if (action === "edit") {
      newsIdInput.value = id;
      newsTitle.value = data.title;
      newsBody.value = data.body;
      newsPublished.checked = !!data.published;
      newsFormTitle.textContent = "Edit News";
      newsSaveBtn.textContent = "Update News";
      show(newsCancelBtn);
      newsForm.scrollIntoView({ behavior: "smooth", block: "start" });
      newsTitle.focus();
      return;
    }

    if (action === "toggle") {
      button.disabled = true;
      request("/api/news/" + id, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: data.title, body: data.body, published: !data.published }),
      }).then(function () {
        setMessage(newsSuccess, data.published ? "Article unpublished." : "Article published.");
        loadNews();
      }).catch(function (err) { setMessage(newsError, err.message); button.disabled = false; });
      return;
    }

    if (window.confirm("Delete this news article? This cannot be undone.")) {
      request("/api/news/" + id, { method: "DELETE" }).then(function () {
        setMessage(newsSuccess, "News article deleted.");
        loadNews();
      }).catch(function (err) { setMessage(newsError, err.message); });
    }
  });

  newsForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(newsError, null);
    setMessage(newsSuccess, null);
    newsSaveBtn.disabled = true;

    var id = newsIdInput.value;
    var payload = {
      title: newsTitle.value.trim(),
      body: newsBody.value.trim(),
      published: newsPublished.checked,
    };

    request(id ? "/api/news/" + id : "/api/news", {
      method: id ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function () {
      resetNewsForm();
      setMessage(newsSuccess, id ? "News article updated." : (payload.published ? "News article published." : "News saved as draft."));
      loadNews();
    }).catch(function (err) {
      setMessage(newsError, err.message);
    }).finally(function () {
      newsSaveBtn.disabled = false;
    });
  });

  /* ---------- Fixtures ---------- */

  var fixtureForm = document.getElementById("fixture-form");
  var fixtureFormTitle = document.getElementById("fixture-form-title");
  var fixtureIdInput = document.getElementById("fixture-id");
  var fixtureOpponent = document.getElementById("fixture-opponent");
  var fixtureDate = document.getElementById("fixture-date");
  var fixtureTime = document.getElementById("fixture-time");
  var fixtureVenue = document.getElementById("fixture-venue");
  var fixtureStatus = document.getElementById("fixture-status");
  var fixtureScore = document.getElementById("fixture-score");
  var fixtureError = document.getElementById("fixture-error");
  var fixtureSuccess = document.getElementById("fixture-success");
  var fixtureSaveBtn = document.getElementById("fixture-save-btn");
  var fixtureCancelBtn = document.getElementById("fixture-cancel-btn");
  var adminFixtures = document.getElementById("admin-fixtures");

  var STATUS_LABELS = {
    scheduled: "Scheduled",
    live: "Live",
    completed: "Completed",
    postponed: "Postponed",
    cancelled: "Cancelled",
  };

  function loadFixtures() {
    adminFixtures.innerHTML = '<div class="state-message">Loading fixtures&hellip;</div>';
    request("/api/fixtures").then(function (rows) {
      statFixtures.textContent = rows.length;
      if (rows.length === 0) {
        adminFixtures.innerHTML = '<div class="state-message">No fixtures yet. Use the form above to add the first fixture.</div>';
        return;
      }
      adminFixtures.innerHTML = rows.map(function (fx) {
        var when = escapeHtml(fx.matchDate) + (fx.matchTime ? " &middot; " + escapeHtml(fx.matchTime) : "");
        var score = fx.score ? " &middot; " + escapeHtml(fx.score) : "";
        return '<article class="admin-fixture-item" data-id="' + fx.id + '" data-fixture="' + escapeHtml(JSON.stringify({ opponent: fx.opponent, matchDate: fx.matchDate, matchTime: fx.matchTime, venue: fx.venue, status: fx.status, score: fx.score })) + '">' +
          '<span class="fx-when">' + when + "</span>" +
          '<span class="fx-title">vs ' + escapeHtml(fx.opponent) + "</span>" +
          '<span class="fx-venue">' + escapeHtml(fx.venue || "") + "</span>" +
          '<span class="fx-badge ' + escapeHtml(fx.status) + '">' + escapeHtml(STATUS_LABELS[fx.status] || fx.status) + "</span>" +
          '<span class="fx-venue">' + escapeHtml(fx.score || "") + "</span>" +
          '<div class="ap-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="edit">Edit</button>' +
          '<button type="button" class="btn btn-danger" data-action="delete">Delete</button>' +
          "</div></article>";
      }).join("");
    }).catch(function (err) {
      adminFixtures.innerHTML = "";
      if (err.status === 401) { goToLogin(); return; }
      var div = document.createElement("div");
      div.className = "state-message";
      div.textContent = err.message;
      adminFixtures.appendChild(div);
    });
  }

  function resetFixtureForm() {
    fixtureForm.reset();
    fixtureIdInput.value = "";
    fixtureFormTitle.textContent = "Add Fixture";
    fixtureSaveBtn.textContent = "Save Fixture";
    hide(fixtureCancelBtn);
    setMessage(fixtureError, null);
    setMessage(fixtureSuccess, null);
  }

  fixtureCancelBtn.addEventListener("click", resetFixtureForm);

  adminFixtures.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var item = button.closest(".admin-fixture-item");
    var id = Number(item.getAttribute("data-id"));
    var data = JSON.parse(item.getAttribute("data-fixture"));

    if (button.getAttribute("data-action") === "edit") {
      fixtureIdInput.value = id;
      fixtureOpponent.value = data.opponent;
      fixtureDate.value = data.matchDate;
      fixtureTime.value = data.matchTime || "";
      fixtureVenue.value = data.venue || "";
      fixtureStatus.value = data.status;
      fixtureScore.value = data.score || "";
      fixtureFormTitle.textContent = "Edit Fixture";
      fixtureSaveBtn.textContent = "Update Fixture";
      show(fixtureCancelBtn);
      fixtureForm.scrollIntoView({ behavior: "smooth", block: "start" });
      fixtureOpponent.focus();
      return;
    }

    if (window.confirm("Delete this fixture? This cannot be undone.")) {
      request("/api/fixtures/" + id, { method: "DELETE" }).then(function () {
        setMessage(fixtureSuccess, "Fixture deleted.");
        loadFixtures();
      }).catch(function (err) { setMessage(fixtureError, err.message); });
    }
  });

  fixtureForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(fixtureError, null);
    setMessage(fixtureSuccess, null);
    fixtureSaveBtn.disabled = true;

    var id = fixtureIdInput.value;
    var payload = {
      opponent: fixtureOpponent.value.trim(),
      matchDate: fixtureDate.value,
      matchTime: fixtureTime.value,
      venue: fixtureVenue.value.trim(),
      status: fixtureStatus.value,
      score: fixtureScore.value.trim(),
    };

    request(id ? "/api/fixtures/" + id : "/api/fixtures", {
      method: id ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function () {
      resetFixtureForm();
      setMessage(fixtureSuccess, id ? "Fixture updated." : "Fixture added.");
      loadFixtures();
    }).catch(function (err) {
      setMessage(fixtureError, err.message);
    }).finally(function () {
      fixtureSaveBtn.disabled = false;
    });
  });

  /* ---------- Team Chat moderation ---------- */

  var announceForm = document.getElementById("announce-form");
  var announceBody = document.getElementById("announce-body");
  var announceError = document.getElementById("announce-error");
  var announceSuccess = document.getElementById("announce-success");
  var announceSaveBtn = document.getElementById("announce-save-btn");
  var adminMessages = document.getElementById("admin-messages");
  var adminUsers = document.getElementById("admin-users");

  var CHAT_ROLE_LABELS = { player: "Player", coach: "Coach", admin: "Admin" };

  function formatChatTime(value) {
    var d = new Date(value);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) +
      " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function loadChatModeration() {
    loadAdminMessages();
    loadChatUsers();
  }

  function loadAdminMessages() {
    adminMessages.innerHTML = '<div class="state-message">Loading chat messages&hellip;</div>';
    request("/api/chat/messages").then(function (data) {
      var msgs = (data.messages || []).slice().reverse();
      if (msgs.length === 0) {
        adminMessages.innerHTML = '<div class="state-message">No chat messages yet.</div>';
        return;
      }
      adminMessages.innerHTML = msgs.map(function (m) {
        var badge = m.kind === "announcement" ? '<span class="chat-kind">Announcement</span>' : "";
        return '<article class="admin-msg-item" data-id="' + m.id + '">' +
          '<div class="am-main">' +
          "<header><strong>" + escapeHtml(m.authorName) + "</strong>" +
          ' <span class="chat-role ' + escapeHtml(m.authorRole) + '">' + escapeHtml(CHAT_ROLE_LABELS[m.authorRole] || m.authorRole) + "</span>" + badge + "</header>" +
          '<p class="am-body">' + escapeHtml(m.body) + "</p>" +
          "<time>" + escapeHtml(formatChatTime(m.createdAt)) + "</time>" +
          "</div>" +
          '<div class="ap-actions"><button type="button" class="btn btn-danger" data-action="delete">Delete</button></div>' +
          "</article>";
      }).join("");
    }).catch(function (err) {
      adminMessages.innerHTML = '<div class="state-message">' + escapeHtml(err.message) + "</div>";
    });
  }

  function loadChatUsers() {
    adminUsers.innerHTML = '<div class="state-message">Loading chat users&hellip;</div>';
    request("/api/chat/users").then(function (data) {
      var users = data.users || [];
      statChat.textContent = users.length;
      if (users.length === 0) {
        adminUsers.innerHTML = '<div class="state-message">No one has registered for the Team Chat yet.</div>';
        return;
      }
      adminUsers.innerHTML = users.map(function (u) {
        var statusBadge = u.status === "active"
          ? '<span class="chat-status active">Active</span>'
          : '<span class="chat-status disabled">Disabled</span>';
        return '<article class="admin-user-item" data-id="' + u.id + '">' +
          '<div class="au-main">' +
          "<header><strong>" + escapeHtml(u.displayName) + "</strong>" + statusBadge + "</header>" +
          '<p class="au-meta">@' + escapeHtml(u.username) + " &middot; " + escapeHtml(CHAT_ROLE_LABELS[u.role] || u.role) + "</p>" +
          "</div>" +
          '<div class="au-controls">' +
          '<label class="au-label" for="role-' + u.id + '">Role</label>' +
          '<select id="role-' + u.id + '" data-field="role">' +
          '<option value="player"' + (u.role === "player" ? " selected" : "") + ">Player</option>" +
          '<option value="coach"' + (u.role === "coach" ? " selected" : "") + ">Coach</option>" +
          '<option value="admin"' + (u.role === "admin" ? " selected" : "") + ">Admin</option>" +
          "</select>" +
          '<button type="button" class="btn btn-ghost" data-action="toggle-status">' + (u.status === "active" ? "Disable" : "Enable") + "</button>" +
          '<button type="button" class="btn btn-danger" data-action="delete">Delete</button>' +
          '<p class="form-error hidden" role="alert"></p>' +
          "</div></article>";
      }).join("");
    }).catch(function (err) {
      adminUsers.innerHTML = '<div class="state-message">' + escapeHtml(err.message) + "</div>";
    });
  }

  announceForm.addEventListener("submit", function (event) {
    event.preventDefault();
    setMessage(announceError, null);
    setMessage(announceSuccess, null);
    announceSaveBtn.disabled = true;
    request("/api/chat/announcements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: announceBody.value.trim() }),
    }).then(function () {
      announceBody.value = "";
      setMessage(announceSuccess, "Announcement posted to the Team Chat.");
      loadAdminMessages();
    }).catch(function (err) {
      setMessage(announceError, err.message);
    }).finally(function () {
      announceSaveBtn.disabled = false;
    });
  });

  adminMessages.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action='delete']");
    if (!button) return;
    var id = Number(button.closest(".admin-msg-item").getAttribute("data-id"));
    if (!window.confirm("Delete this message? This cannot be undone.")) return;
    button.disabled = true;
    request("/api/chat/messages/" + id, { method: "DELETE" }).then(function () {
      loadAdminMessages();
    }).catch(function (err) {
      button.disabled = false;
      window.alert(err.message);
    });
  });

  adminUsers.addEventListener("change", function (event) {
    var select = event.target.closest("select[data-field='role']");
    if (!select) return;
    var item = select.closest(".admin-user-item");
    var id = Number(item.getAttribute("data-id"));
    var errEl = item.querySelector(".form-error");
    setMessage(errEl, null);
    select.disabled = true;
    request("/api/chat/users/" + id, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: select.value }),
    }).then(function () {
      loadChatUsers();
    }).catch(function (err) {
      setMessage(errEl, err.message);
      select.disabled = false;
    });
  });

  adminUsers.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var item = button.closest(".admin-user-item");
    var id = Number(item.getAttribute("data-id"));
    var errEl = item.querySelector(".form-error");
    var action = button.getAttribute("data-action");

    if (action === "toggle-status") {
      setMessage(errEl, null);
      button.disabled = true;
      var disabling = button.textContent.trim() === "Disable";
      request("/api/chat/users/" + id, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: disabling ? "disabled" : "active" }),
      }).then(function () {
        loadChatUsers();
      }).catch(function (err) {
        setMessage(errEl, err.message);
        button.disabled = false;
      });
      return;
    }

    if (action === "delete") {
      if (!window.confirm("Delete this chat user? Their messages stay in the room but they can no longer sign in. This cannot be undone.")) return;
      setMessage(errEl, null);
      button.disabled = true;
      request("/api/chat/users/" + id, { method: "DELETE" }).then(function () {
        loadChatUsers();
      }).catch(function (err) {
        setMessage(errEl, err.message);
        button.disabled = false;
      });
    }
  });
})();
