const matches = document.getElementById("matches");
const message = document.getElementById("message");
const refreshBtn = document.getElementById("refreshBtn");
const tabs = document.querySelectorAll(".tab");

let currentMode = "live";

function localDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showMessage(text) {
  message.textContent = text;
  message.style.display = "block";
}

function statusLabel(status) {
  if (status === "1H") return "1º TEMPO";
  if (status === "2H") return "2º TEMPO";
  if (status === "HT") return "INTERVALO";
  if (status === "FT") return "ENCERRADO";
  if (status === "NS") return "AGENDADO";
  return status || "PARTIDA";
}

async function loadMatches() {
  matches.innerHTML = "";
  showMessage("Buscando partidas...");

  let endpoint = "/api/fixtures?live=all";

  if (currentMode === "today") {
    endpoint = `/api/fixtures?date=${localDate()}`;
  }

  if (currentMode === "next") {
    endpoint = "/api/fixtures?next=20";
  }

  try {
    const response = await fetch(endpoint);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Não foi possível carregar os jogos.");
    }

    const games = data.response || [];

    if (!games.length) {
      showMessage("Nenhuma partida encontrada nesta categoria.");
      return;
    }

    message.style.display = "none";

    games.forEach(game => {
      const fixture = game.fixture || {};
      const teams = game.teams || {};
      const goals = game.goals || {};
      const league = game.league || {};

      const card = document.createElement("article");
      card.className = "match-card";

      const top = document.createElement("div");
      top.className = "match-top";

      const competition = document.createElement("span");
      competition.textContent = league.name || "Futebol";

      const status = document.createElement("span");
      status.className = "match-status";
      status.textContent = statusLabel(fixture.status?.short);

      top.append(competition, status);

      const teamLine = document.createElement("div");
      teamLine.className = "team-line";

      const home = document.createElement("span");
      home.className = "team-name";
      home.textContent = teams.home?.name || "Mandante";

      const score = document.createElement("strong");
      score.className = "score";
      score.textContent = `${goals.home ?? "-"}  ×  ${goals.away ?? "-"}`;

      const away = document.createElement("span");
      away.className = "team-name";
      away.textContent = teams.away?.name || "Visitante";

      teamLine.append(home, score, away);

      const details = document.createElement("div");
      details.className = "match-details";
      const date = fixture.date ? new Date(fixture.date) : null;
      details.textContent = date && !Number.isNaN(date.getTime())
        ? date.toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
          })
        : "Horário indisponível";

      const statsButton = document.createElement("button");
      statsButton.className = "stats-btn";
      statsButton.textContent = "Ver estatísticas";
      statsButton.addEventListener("click", () => loadStats(fixture.id));

      card.append(top, teamLine, details, statsButton);
      matches.appendChild(card);
    });
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadStats(id) {
  if (!id) return;

  try {
    const response = await fetch(`/api/fixtures/${id}/statistics`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Erro ao buscar estatísticas.");
    }

    const teams = data.response || [];

    if (!teams.length) {
      alert("Estatísticas ainda não disponíveis para esta partida.");
      return;
    }

    const lines = [];

    teams.forEach(team => {
      lines.push(team.team?.name || "Equipe");

      (team.statistics || []).forEach(stat => {
        lines.push(`${stat.type}: ${stat.value ?? "-"}`);
      });

      lines.push("");
    });

    alert(lines.join("\n"));
  } catch (error) {
    alert(error.message);
  }
}

tabs.forEach(tab => {
  tab.addEventListener("click", () => {
    tabs.forEach(item => item.classList.remove("active"));
    tab.classList.add("active");
    currentMode = tab.dataset.mode;
    loadMatches();
  });
});

refreshBtn.addEventListener("click", loadMatches);

loadMatches();
