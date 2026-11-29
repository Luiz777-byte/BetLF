
const matchesEl = document.querySelector("#matches");
const noticeEl = document.querySelector("#notice");
const todayLabel = document.querySelector("#todayLabel");
const tabs = [...document.querySelectorAll(".tab")];

let mode = "live";

todayLabel.textContent = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric"
}).format(new Date());

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function timeOf(f) {
  return new Date(f.fixture?.date).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function statusOf(f) {
  const s = f.fixture?.status;

  if (s?.short === "NS") return timeOf(f);
  if (["FT", "AET", "PEN"].includes(s?.short)) return "Encerrado";

  return s?.elapsed != null
    ? `${s.elapsed}'`
    : (s?.long || "Em andamento");
}

function render(list) {
  if (!list.length) {
    matchesEl.innerHTML =
      `<div class="empty-card">Nenhuma partida encontrada nesta categoria agora.</div>`;
    return;
  }

  matchesEl.innerHTML = list.map(f => {
    const home = f.teams?.home || {};
    const away = f.teams?.away || {};
    const goals = f.goals || {};

    const live =
      f.fixture?.status?.short !== "NS" &&
      !["FT", "AET", "PEN"].includes(f.fixture?.status?.short);

    const score =
      goals.home == null && goals.away == null
        ? "VS"
        : `${goals.home ?? 0} : ${goals.away ?? 0}`;

    return `
      <article class="match-card">
        <div class="match-top">
          <span class="league">
            ${safe(f.league?.name)} · ${safe(f.league?.country)}
          </span>
          <span class="${live ? "status-live" : ""}">
            ${safe(statusOf(f))}
          </span>
        </div>

        <div class="teams">
          <div class="team">
            <img src="${safe(home.logo)}" alt=""
              onerror="this.style.visibility='hidden'">
            <span class="team-name">${safe(home.name || "Time da casa")}</span>
          </div>

          <div class="score">${safe(score)}</div>

          <div class="team away">
            <span class="team-name">${safe(away.name || "Visitante")}</span>
            <img src="${safe(away.logo)}" alt=""
              onerror="this.style.visibility='hidden'">
          </div>
        </div>

        <div class="match-bottom">
          <span>${safe(f.fixture?.venue?.name || "Local não informado")}</span>
          <button class="details-btn" data-fixture="${Number(f.fixture?.id)}">
            Ver estatísticas ↗
          </button>
        </div>
      </article>
    `;
  }).join("");

  matchesEl.querySelectorAll("[data-fixture]").forEach(btn => {
    btn.addEventListener("click", () => showStats(btn.dataset.fixture));
  });
}

async function load() {
  matchesEl.innerHTML =
    `<div class="loading-card"><span class="spinner"></span> Buscando partidas…</div>`;

  noticeEl.className = "notice";
  noticeEl.textContent = "Atualizando dados…";

  const query =
    mode === "live"
      ? "?live=all"
      : mode === "next"
        ? "?next=20"
        : `?date=${new Date().toISOString().slice(0, 10)}`;

  try {
    const response = await fetch(`/api/fixtures${query}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Não foi possível carregar os jogos.");
    }

    render(data.response || []);

    noticeEl.textContent =
      `Dados atualizados • ${data.results ?? (data.response || []).length} partida(s)`;

  } catch (error) {
    matchesEl.innerHTML =
      `<div class="empty-card">Não foi possível carregar as partidas.<br><br>${safe(error.message)}</div>`;

    noticeEl.className = "notice error";
    noticeEl.textContent = "Verifique a conexão do servidor e a configuração da API.";
  }
}

function ensureStatsModal() {
  if (document.querySelector("#statsModal")) return;

  document.body.insertAdjacentHTML("beforeend", `
    <div class="stats-modal" id="statsModal">
      <div class="stats-dialog">
        <div class="stats-header">
          <div>
            <span class="stats-eyebrow">BETLF • ANÁLISE</span>
            <h2>Estatísticas da partida</h2>
          </div>
          <button class="stats-close" id="closeStats">×</button>
        </div>
        <div id="statsContent"></div>
      </div>
    </div>
  `);

  document.querySelector("#closeStats").addEventListener("click", closeStats);

  document.querySelector("#statsModal").addEventListener("click", event => {
    if (event.target.id === "statsModal") closeStats();
  });
}

function closeStats() {
  document.querySelector("#statsModal")?.classList.remove("open");
}

function formatStat(type, value) {
  const name = String(type || "Estatística");

  if (
    name.toLowerCase().includes("possession") ||
    name.toLowerCase().includes("accuracy")
  ) {
    return `${value}%`;
  }

  return String(value);
}

function renderStats(teams) {
  const content = document.querySelector("#statsContent");

  if (!teams.length) {
    content.innerHTML =
      `<div class="empty-card">Estatísticas ainda não disponíveis para esta partida.</div>`;
    return;
  }

  const home = teams[0] || {};
  const away = teams[1] || {};

  const homeStats = home.statistics || [];
  const awayStats = away.statistics || [];

  const rows = homeStats.map(stat => {
    const other = awayStats.find(item => item.type === stat.type);

    if (stat.value == null && other?.value == null) return "";

    return `
      <div class="stat-row">
        <span>${safe(formatStat(stat.type, stat.value ?? 0))}</span>
        <div class="stat-name">${safe(stat.type)}</div>
        <span>${safe(formatStat(other?.type, other?.value ?? 0))}</span>
      </div>
    `;
  }).join("");

  content.innerHTML = `
    <div class="stats-teams">
      <div class="stats-team">
        <img src="${safe(home.team?.logo)}" alt=""
          onerror="this.style.visibility='hidden'">
        <strong>${safe(home.team?.name || "Time da casa")}</strong>
      </div>
      <div class="stats-team">
        <img src="${safe(away.team?.logo)}" alt=""
          onerror="this.style.visibility='hidden'">
        <strong>${safe(away.team?.name || "Visitante")}</strong>
      </div>
    </div>

    <div class="stats-list">
      ${rows || `<div class="empty-card">Sem dados estatísticos disponíveis.</div>`}
    </div>
  `;
}

async function showStats(id) {
  if (!id) return;

  ensureStatsModal();

  const modal = document.querySelector("#statsModal");
  const content = document.querySelector("#statsContent");

  modal.classList.add("open");
  content.innerHTML =
    `<div class="loading-card"><span class="spinner"></span> Carregando estatísticas…</div>`;

  try {
    const response = await fetch(`/api/fixtures/${id}/statistics`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Estatísticas indisponíveis.");
    }

    renderStats(data.response || []);

  } catch (error) {
    content.innerHTML =
      `<div class="empty-card">${safe(error.message)}</div>`;
  }
}

tabs.forEach(tab => {
  tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    tabs.forEach(item => item.classList.toggle("active", item === tab));
    load();
  });
});

document.querySelector("#refreshBtn").addEventListener("click", load);

load();
