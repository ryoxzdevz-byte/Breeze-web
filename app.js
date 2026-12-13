/* Breeze website — release sync and the anonymous live network counter.
   Everything else on the page works without JavaScript. */
(() => {
  "use strict";

  const OWNER = "ryoxzdevz-byte";
  const REPO = "Breeze-Server-Manager";
  const API_LATEST = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;
  const FALLBACK_RELEASE = "data/release.json";

  // Same topic the desktop app publishes its presence heartbeat to.
  const PRESENCE_TOPIC = "breeze-net-6b3f9d2a";
  const PRESENCE_WINDOW_MS = 15 * 60 * 1000;
  const PRESENCE_POLL_MS = 60 * 1000;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));

  const clampCount = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.max(0, Math.min(9999, Math.floor(number)));
  };

  const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  };

  const timeAgo = (timestamp) => {
    if (!timestamp) return "—";
    const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
    if (seconds < 45) return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    return `${Math.round(hours / 24)} d ago`;
  };

  /* ------------------------------------------------------------ release */

  const inlineMarkdown = (text) => {
    let html = escapeHtml(text);
    html = html.replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>',
    );
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    return html;
  };

  const parseReleaseNotes = (body) => {
    const lines = String(body || "").replace(/\r\n/g, "\n").split("\n");
    let bullets = lines
      .map((line) => line.trim())
      .filter((line) => /^[-*]\s+/.test(line) && !/^\*\*/.test(line))
      .map((line) => line.replace(/^[-*]\s+/, "").trim())
      .filter(Boolean);

    if (!bullets.length) {
      const paragraph = lines
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
        .join(" ")
        .replace(/\s+/g, " ");
      bullets = paragraph
        .split(/(?<=[.!?])\s+/)
        .map((sentence) => sentence.trim())
        .filter((sentence) => sentence.length > 12)
        .slice(0, 3);
    }

    return bullets
      .slice(0, 6)
      .map((item) => (item.length > 320 ? `${item.slice(0, 317).trimEnd()}.` : item));
  };

  const renderRelease = (release) => {
    if (!release || !release.tag_name) return;

    const version = release.tag_name;
    const title = release.name || `Breeze ${version}`;
    const page = release.html_url || `https://github.com/${OWNER}/${REPO}/releases`;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const installer = assets.find((asset) => /\.(exe|msi)$/i.test(asset.name || ""));
    const download = installer && installer.browser_download_url
      ? installer.browser_download_url
      : page;

    $$("[data-version]").forEach((node) => {
      node.textContent = version.replace(/^v/i, "");
    });

    const set = (selector, text) => {
      const node = $(selector);
      if (node) node.textContent = text;
    };

    set("#release-version", version);
    set("#release-title", title);
    set("#release-date", formatDate(release.published_at || release.created_at));

    const link = $("#release-link");
    if (link) link.href = page;

    const downloadLink = $("#release-download");
    if (downloadLink) downloadLink.href = download;

    const notes = $("#release-notes");
    if (notes) {
      const items = parseReleaseNotes(release.body);
      notes.innerHTML = items.length
        ? items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join("")
        : "<li>This release has no written notes. Open it on GitHub for the full diff.</li>";
    }

    set("#release-sync", "just now");
  };

  const loadRelease = async () => {
    let release = null;

    try {
      const response = await fetch(API_LATEST, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (response.ok) release = await response.json();
    } catch (_error) {
      /* offline or rate limited: use the bundled copy */
    }

    if (!release) {
      try {
        const response = await fetch(FALLBACK_RELEASE, { cache: "no-store" });
        if (response.ok) release = await response.json();
      } catch (_error) {
        /* keep the static markup */
      }
    }

    if (release) renderRelease(release);
  };

  /* ------------------------------------------------------------ network */

  const stateNode = $("#network-state");
  const statusNode = $("#network-status");
  const heroNodes = {
    servers: $("#hero-servers"),
    players: $("#hero-players"),
    badge: $("#hero-live"),
  };
  const nodes = {
    servers: $("#stat-servers"),
    players: $("#stat-players"),
    instances: $("#stat-instances"),
    sync: $("#stat-sync"),
  };

  const renderNetwork = ({ instances, servers, players, newest }) => {
    if (nodes.servers) nodes.servers.textContent = String(servers);
    if (nodes.players) nodes.players.textContent = String(players);
    if (nodes.instances) nodes.instances.textContent = String(instances);
    if (nodes.sync) nodes.sync.textContent = timeAgo(newest);
    if (heroNodes.servers) heroNodes.servers.textContent = String(servers);
    if (heroNodes.players) heroNodes.players.textContent = String(players);

    if (stateNode) {
      stateNode.dataset.state = servers > 0 ? "live" : "idle";
    }
    if (heroNodes.badge) {
      heroNodes.badge.dataset.state = instances > 0 ? "live" : "idle";
    }

    if (!statusNode) return;

    if (instances === 0) {
      statusNode.textContent = "Nobody has Breeze open right now. Start it and this line fills in on its own.";
    } else if (servers === 0) {
      const computers = instances === 1 ? "one computer" : `${instances} computers`;
      statusNode.textContent = `Breeze is open on ${computers}. No server is running at the moment.`;
    } else {
      const serverWord = servers === 1 ? "server is" : "servers are";
      const computers = instances === 1 ? "one computer" : `${instances} computers`;
      statusNode.textContent = `${servers} ${serverWord} running across ${computers}.`;
    }
  };

  let poll = null;

  const loadNetwork = async () => {
    try {
      const response = await fetch(
        `https://ntfy.sh/${PRESENCE_TOPIC}/json?poll=1&since=20m`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(`ntfy ${response.status}`);

      const text = await response.text();
      const cutoff = Date.now() - PRESENCE_WINDOW_MS;
      const latest = new Map();
      let newest = 0;

      text.split("\n").forEach((line) => {
        if (!line.trim()) return;

        let event;
        try { event = JSON.parse(line); } catch (_error) { return; }
        if (event.event !== "message" || typeof event.message !== "string") return;

        let heartbeat;
        try { heartbeat = JSON.parse(event.message); } catch (_error) { return; }
        if (!heartbeat || typeof heartbeat.id !== "string") return;

        const when = Number(event.time) * 1000;
        if (when && when < cutoff) return;

        const previous = latest.get(heartbeat.id);
        if (!previous || when >= previous.when) {
          latest.set(heartbeat.id, {
            when,
            servers: clampCount(heartbeat.servers),
            players: clampCount(heartbeat.players),
          });
        }
        if (when > newest) newest = when;
      });

      let servers = 0;
      let players = 0;
      latest.forEach((entry) => {
        servers += entry.servers;
        players += entry.players;
      });

      renderNetwork({ instances: latest.size, servers, players, newest });
    } catch (_error) {
      if (stateNode) stateNode.dataset.state = "error";
      if (heroNodes.badge) heroNodes.badge.dataset.state = "error";
      if (statusNode) statusNode.textContent = "Couldn't reach the counter. Trying again in a minute.";
    }
  };

  const startNetwork = () => {
    if (poll === null) poll = window.setInterval(loadNetwork, PRESENCE_POLL_MS);
    loadNetwork();
  };

  /* -------------------------------------------------------- interface demos */

  const initShowcase = () => {
    const tabs = $$(".showcase__tab");
    const image = $("#showcase-image");
    const title = $("#showcase-title");
    const caption = $("#showcase-caption");
    const frame = $(".showcase__window");
    if (!tabs.length || !image) return;

    tabs.forEach((tab) => {
      const preload = new Image();
      preload.src = `assets/screenshots/${tab.dataset.shot}.png`;

      tab.addEventListener("click", () => {
        if (tab.classList.contains("is-active")) return;
        tabs.forEach((other) => {
          const active = other === tab;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-selected", String(active));
        });
        if (frame) frame.classList.add("is-switching");
        window.setTimeout(() => {
          image.src = `assets/screenshots/${tab.dataset.shot}.png`;
          image.alt = tab.dataset.alt || image.alt;
          if (title) title.textContent = tab.dataset.title || "Breeze";
          if (caption) caption.textContent = tab.dataset.caption || "";
          window.setTimeout(() => {
            if (frame) frame.classList.remove("is-switching");
          }, 90);
        }, 150);
      });
    });
  };

  const initForkPicker = () => {
    const buttons = $$(".fork");
    const name = $("#fork-name");
    const note = $("#fork-note");
    if (!buttons.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        buttons.forEach((other) => other.classList.toggle("is-active", other === btn));
        if (name) name.textContent = btn.dataset.fork || "";
        if (note) note.textContent = btn.dataset.note || "";
      });
    });
  };

  const initConfigDemo = () => {
    $$(".config-demo .switch").forEach((btn) => {
      btn.addEventListener("click", () => {
        const on = btn.classList.toggle("is-on");
        btn.setAttribute("aria-checked", String(on));
      });
    });

    const range = $("#view-distance");
    const output = $("#view-distance-value");
    if (!range || !output) return;
    const sync = () => { output.textContent = range.value; };
    range.addEventListener("input", sync);
    sync();
  };

  const initJarDemo = () => {
    const button = $("#jar-demo");
    const drop = $("#jar-drop");
    const result = $("#jar-result");
    if (!button || !drop || !result) return;
    let resetTimer = null;

    const reset = () => {
      button.classList.remove("is-resolved");
      drop.hidden = false;
      result.hidden = true;
    };

    button.addEventListener("click", () => {
      if (button.classList.contains("is-resolved")) return;
      window.clearTimeout(resetTimer);
      button.classList.add("is-resolved");
      drop.hidden = true;
      result.hidden = false;
      resetTimer = window.setTimeout(reset, 4800);
    });
  };

  const initDiscordPreview = () => {
    const toggle = $("#discord-toggle");
    const card = $("#discord-card");
    if (!toggle || !card) return;

    toggle.addEventListener("click", () => {
      const open = card.hidden;
      card.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    });
  };

  const initBrandScroll = () => {
    const brand = $(".brand");
    if (!brand) return;
    brand.addEventListener("click", (event) => {
      event.preventDefault();
      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    });
  };

  const initCleanse = () => {
    const button = $("#cleanse-button");
    const card = $("#cleanse-card");
    if (!button || !card) return;
    let running = false;

    button.addEventListener("click", () => {
      if (running) return;
      running = true;
      card.classList.add("is-cleansing");
      window.setTimeout(() => {
        card.classList.remove("is-cleansing");
        running = false;
      }, 1150);
    });
  };

  const initVersus = () => {
    const versus = $("#versus");
    const range = $("#versus-range");
    if (!versus || !range) return;

    const sync = () => {
      versus.style.setProperty("--versus", `${range.value}%`);
      range.setAttribute("aria-valuetext", `${range.value}% Breeze`);
    };
    range.addEventListener("input", sync);
    sync();
  };

  /* --------------------------------------------------------------- init */

  const init = () => {
    const year = $("#year");
    if (year) year.textContent = String(new Date().getFullYear());

    initBrandScroll();
    initShowcase();
    initForkPicker();
    initConfigDemo();
    initJarDemo();
    initDiscordPreview();
    initCleanse();
    initVersus();

    loadRelease();
    startNetwork();

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") loadNetwork();
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
