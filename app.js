const matchesEl = document.querySelector("#matches");
const noticeEl = document.querySelector("#notice");
const todayLabel = document.querySelector("#todayLabel");
const tabs = [...document.querySelectorAll(".tab")];
let mode = "live";

const today = new Intl.DateTimeFormat("pt-BR", { day:"2-digit", month:"long", year:"numeric" }).format(new Date());
todayLabel.textContent = today;

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function timeOf(f) {
  return new Date(f.fixture?.date).toLocaleTimeString("pt-BR", {hour:"2-digit",minute:"2-digit"});
}
function statusOf(f) {
  const s = f.fixture?.status;
  if (s?.short === "NS") return timeOf(f);
  if (["FT","AET","PEN"].includes(s?.short)) return "Encerrado";
  return s?.elapsed != null ? `${s.elapsed}'` : (s?.long || "Em andamento");
}
function render(list) {
  if (!list.length) {
    matchesEl.innerHTML = `<div class="empty-card">Nenhuma partida encontrada nesta categoria agora.</div>`;
    return;
  }
  matchesEl.innerHTML = list.map(f => {
    const home = f.teams?.home || {}, away = f.teams?.away || {};
    const goals = f.goals || {};
    const live = f.fixture?.status?.short !== "NS" && !["FT","AET","PEN"].includes(f.fixture?.status?.short);
    const score = goals.home == null && goals.away == null ? "VS" : `${goals.home ?? 0} : ${goals.away ?? 0}`;
    return `<article class="match-card">
      <div class="match-top"><span class="league">${safe(f.league?.name)} · ${safe(f.league?.country)}</span><span class="${live ? "status-live" : ""}">${safe(statusOf(f))}</span></div>
      <div class="teams">
        <div class="team"><img src="${safe(home.logo)}" alt="" onerror="this.style.visibility='hidden'"><span class="team-name">${safe(home.name || "Time da casa")}</span></div>
        <div class="score">${safe(score)}</div>
        <div class="team away"><span class="team-name">${safe(away.name || "Visitante")}</span><img src="${safe(away.logo)}" alt="" onerror="this.style.visibility='hidden'"></div>
      </div>
      <div class="match-bottom"><span>${safe(f.fixture?.venue?.name || "Local não informado")}</span><button class="details-btn" data-fixture="${Number(f.fixture?.id)}">Estatísticas ↗</button></div>
    </article>`;
  }).join("");
  matchesEl.querySelectorAll("[data-fixture]").forEach(btn => btn.addEventListener("click", () => showStats(btn.dataset.fixture)));
}
async function load() {
  matchesEl.innerHTML = `<div class="loading-card"><span class="spinner"></span> Buscando partidas…</div>`;
  noticeEl.className = "notice";
  noticeEl.textContent = "Atualizando dados…";
  const query = mode === "live" ? "?live=all" : mode === "next" ? "?next=20" : `?date=${new Date().toISOString().slice(0,10)}`;
  try {
    const response = await fetch(`/api/fixtures${query}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível carregar os jogos.");
    render(data.response || []);
    noticeEl.textContent = `Dados atualizados • ${data.results ?? (data.response || []).length} partida(s)`;
  } catch (error) {
    matchesEl.innerHTML = `<div class="empty-card">Não foi possível carregar as partidas.<br><br>${safe(error.message)}</div>`;
    noticeEl.className = "notice error";
    noticeEl.textContent = "Verifique a conexão do servidor e a configuração da API.";
  }
}
async function showStats(id) {
  if (!id) return;
  noticeEl.className = "notice";
  noticeEl.textContent = "Carregando estatísticas…";
  try {
    const response = await fetch(`/api/fixtures/${id}/statistics`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Estatísticas indisponíveis.");
    const rows = (data.response || []).map(team => {
      const values = (team.statistics || []).filter(s => s.value != null).map(s => `${s.type}: ${s.value}`);
      return `${team.team?.name || "Equipe"}\n${values.join("\n")}`;
    }).join("\n\n");
    alert(rows || "A API ainda não disponibilizou estatísticas para esta partida.");
    noticeEl.textContent = "Estatísticas consultadas.";
  } catch (error) {
    noticeEl.className = "notice error";
    noticeEl.textContent = error.message;
  }
}
tabs.forEach(tab => tab.addEventListener("click", () => {
  mode = tab.dataset.mode;
  tabs.forEach(t => t.classList.toggle("active", t === tab));
  load();
}));
document.querySelector("#refreshBtn").addEventListener("click", load);
load();
