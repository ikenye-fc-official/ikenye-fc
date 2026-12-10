(function () {
  "use strict";

  var playersContainer = document.getElementById("players-container");
  var benchContainer = document.getElementById("bench-container");
  var squadCount = document.getElementById("squad-count");

  function esc(value) {
    var div = document.createElement("div");
    div.textContent = value == null ? "" : String(value);
    return div.innerHTML;
  }

  function placeholderPhoto(label, seed) {
    var hue = (Number(seed) || 0) * 37 % 360;
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">' +
      '<rect width="300" height="300" fill="#1d5c38"/>' +
      '<circle cx="150" cy="118" r="46" fill="hsl(' + hue + ', 30%, 26%)"/>' +
      '<path d="M62 300 C62 208 238 208 238 300 Z" fill="hsl(' + hue + ', 30%, 26%)"/>' +
      '<text x="150" y="272" font-family="Arial Narrow, sans-serif" font-size="30" font-weight="bold" fill="#e8b64c" text-anchor="middle">' +
      esc(label) + "</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function cardHtml(person) {
    var isCoach = person.kind === "coach";
    var label = isCoach ? esc(person.position || "Coach") : "No. " + esc(person.jerseyNumber);
    var photo = person.photoUrl || placeholderPhoto(label, person.jerseyNumber || person.id);
    var subtitle = isCoach
      ? '<p class="jersey">IKENYE FC Technical Team</p>'
      : '<p class="jersey">Jersey No: ' + esc(person.jerseyNumber) + "</p>";
    var tag = person.position
      ? '<span class="position-tag">' + esc(person.position) + "</span>"
      : "";
    return (
      '<article class="player-card">' +
      '<span class="jersey-watermark" aria-hidden="true">' + esc(person.jerseyNumber || "") + "</span>" +
      '<img class="player-photo" src="' + esc(photo) + '" alt="' + esc(person.name) + '" loading="lazy">' +
      "<h3>" + esc(person.name) + "</h3>" +
      subtitle +
      tag +
      "</article>"
    );
  }

  function skeletons(count) {
    var html = "";
    for (var i = 0; i < count; i++) {
      html +=
        '<div class="skeleton-card" aria-hidden="true"><div class="sk-photo"></div>' +
        '<div class="sk-line"></div><div class="sk-line short"></div></div>';
    }
    return html;
  }

  function renderError(container, message) {
    container.innerHTML = "";
    container.removeAttribute("aria-busy");
    var div = document.createElement("div");
    div.className = "state-message";
    div.textContent = message;
    container.appendChild(div);
  }

  function renderList(container, people) {
    container.innerHTML = people.map(cardHtml).join("");
    container.removeAttribute("aria-busy");
  }

  function load(path) {
    return fetch(path).then(function (res) {
      if (!res.ok) throw new Error("Request failed: " + res.status);
      return res.json();
    });
  }

  playersContainer.innerHTML = skeletons(10);
  benchContainer.innerHTML = skeletons(2);

  Promise.all([load("/api/players"), load("/api/coaches")])
    .then(function (results) {
      var players = results[0];
      var coaches = results[1];

      renderList(playersContainer, players);
      renderList(benchContainer, coaches);

      if (players.length === 0) {
        renderError(
          playersContainer,
          "The squad list is empty. Sign in to the club admin to add players."
        );
      }
      if (coaches.length === 0) {
        renderError(
          benchContainer,
          "The technical bench is empty. Sign in to the club admin to add coaches."
        );
      }

      squadCount.textContent = players.length + " REGISTERED PLAYERS";
    })
    .catch(function () {
      renderError(playersContainer, "Could not load the squad. Please refresh the page.");
      renderError(benchContainer, "Could not load the technical bench. Please refresh the page.");
      squadCount.textContent = "";
    });

  /* ---------- Fixtures ---------- */

  var fixturesList = document.getElementById("fixtures-list");
  var galleryGrid = document.getElementById("gallery-grid");
  var newsList = document.getElementById("news-list");

  var STATUS_LABELS = {
    scheduled: "Scheduled",
    live: "Live",
    completed: "Completed",
    postponed: "Postponed",
    cancelled: "Cancelled",
  };

  function formatFixtureDate(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    return isNaN(d) ? dateStr : d.toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric" });
  }

  function loadFixtures() {
    fixturesList.innerHTML = '<div class="state-message">Loading fixtures&hellip;</div>';
    load("/api/fixtures").then(function (rows) {
      fixturesList.removeAttribute("aria-busy");
      if (rows.length === 0) {
        fixturesList.innerHTML = '<div class="state-message">No fixtures announced yet. Check back soon.</div>';
        return;
      }
      fixturesList.innerHTML = rows.map(function (fx) {
        var when = formatFixtureDate(fx.matchDate);
        if (fx.matchTime) when += " &middot; " + esc(fx.matchTime);
        var score = fx.status === "completed" && fx.score
          ? '<span class="fx-score">' + esc(fx.score) + "</span>"
          : "";
        return '<article class="fixture-item">' +
          '<span class="fx-when">' + when + "</span>" +
          '<div class="fx-main"><span class="fx-teams">IKENYE FC <em>vs</em> ' + esc(fx.opponent) + "</span>" +
          (fx.venue ? '<span class="fx-venue">' + esc(fx.venue) + "</span>" : "") + "</div>" +
          '<span class="fx-badge ' + esc(fx.status) + '">' + esc(STATUS_LABELS[fx.status] || fx.status) + "</span>" +
          score +
          "</article>";
      }).join("");
    }).catch(function () {
      fixturesList.removeAttribute("aria-busy");
      fixturesList.innerHTML = '<div class="state-message">Could not load fixtures. Please refresh the page.</div>';
    });
  }

  /* ---------- Gallery ---------- */

  function loadGallery() {
    galleryGrid.innerHTML = skeletons(6);
    load("/api/gallery").then(function (photos) {
      galleryGrid.removeAttribute("aria-busy");
      if (photos.length === 0) {
        galleryGrid.innerHTML = '<div class="state-message">No photos in the gallery yet. Check back soon.</div>';
        return;
      }
      galleryGrid.innerHTML = photos.map(function (photo) {
        return '<figure class="gallery-item">' +
          '<img src="' + esc(photo.photoUrl) + '" alt="' + esc(photo.caption || "IKENYE FC photo") + '" loading="lazy">' +
          (photo.caption ? "<figcaption>" + esc(photo.caption) + "</figcaption>" : "") +
          "</figure>";
      }).join("");
    }).catch(function () {
      galleryGrid.removeAttribute("aria-busy");
      galleryGrid.innerHTML = '<div class="state-message">Could not load the gallery. Please refresh the page.</div>';
    });
  }

  /* ---------- News ---------- */

  function loadNews() {
    newsList.innerHTML = '<div class="state-message">Loading news&hellip;</div>';
    load("/api/news").then(function (posts) {
      newsList.removeAttribute("aria-busy");
      if (posts.length === 0) {
        newsList.innerHTML = '<div class="state-message">No news published yet. Check back soon.</div>';
        return;
      }
      newsList.innerHTML = posts.map(function (post) {
        var d = new Date(post.publishedAt || post.createdAt);
        var when = isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
        return '<article class="news-item">' +
          (when ? "<time>" + esc(when) + "</time>" : "") +
          "<h3>" + esc(post.title) + "</h3>" +
          "<p>" + esc(post.body) + "</p>" +
          "</article>";
      }).join("");
    }).catch(function () {
      newsList.removeAttribute("aria-busy");
      newsList.innerHTML = '<div class="state-message">Could not load news. Please refresh the page.</div>';
    });
  }

  loadFixtures();
  loadGallery();
  loadNews();
})();
