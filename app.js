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

    if (stateNode) {
      stateNode.dataset.state = servers > 0 ? "live" : instances > 0 ? "idle" : "idle";
    }

    if (!statusNode) return;

    if (instances === 0) {
      statusNode.textContent = "No Breeze instance is reporting right now. Open the app and the count shows up here.";
    } else if (servers === 0) {
      const computers = instances === 1 ? "computer" : "computers";
      statusNode.textContent = `Breeze is open on ${instances} ${computers}, but no server is running right now.`;
    } else {
      const serverWord = servers === 1 ? "server" : "servers";
      const computers = instances === 1 ? "computer" : "computers";
      statusNode.textContent = `${servers} ${serverWord} running on ${instances} ${computers}.`;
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
      if (statusNode) statusNode.textContent = "Network report unavailable — retrying in a minute.";
    }
  };

  const startNetwork = () => {
    if (poll === null) poll = window.setInterval(loadNetwork, PRESENCE_POLL_MS);
    loadNetwork();
  };

  /* --------------------------------------------------------------- init */

  const init = () => {
    const year = $("#year");
    if (year) year.textContent = String(new Date().getFullYear());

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
