const matches = document.getElementById("matches");
const message = document.getElementById("message");
const refreshBtn = document.getElementById("refreshBtn");
const tabs = [...document.querySelectorAll(".tab")];

let currentMode = "live";
let loading = false;

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.display = "block";
  message.classList.toggle("error", isError);
  message.classList.toggle("success", !isError);
}

function statusLabel(status, elapsed) {
  if (["1H", "2H", "LIVE"].includes(status)) {
    return elapsed
      ? `AO VIVO • ${elapsed}'`
      : "AO VIVO";
  }

  if (status === "HT") return "INTERVALO";
  if (["FT", "AET", "PEN"].includes(status)) return "ENCERRADO";
  if (status === "NS") return "AGENDADO";
  if (status === "ET") return "PRORROGAÇÃO";
  if (status === "PST") return "ADIADO";
  if (status === "CANC") return "CANCELADO";

  return status || "PARTIDA";
}

function makeTeam(name, logo, alignRight = false) {
  const team = document.createElement("div");

  team.className = `team-block${alignRight ? " away" : ""}`;

  const image = document.createElement("img");

  image.className = "team-logo";
  image.alt = name || "Escudo do time";
  image.loading = "lazy";
  image.src = logo || "";

  image.addEventListener("error", () => {
    image.classList.add("logo-hidden");
  });

  const label = document.createElement("span");

  label.className = "team-name";
  label.textContent = name || "Equipe";

  if (alignRight) {
    team.append(label, image);
  } else {
    team.append(image, label);
  }

  return team;
}

function renderMatches(games) {
  matches.innerHTML = "";

  if (!games.length) {
    showMessage(
      "Nenhuma partida encontrada. Tente atualizar ou consultar outra categoria."
    );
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
    competition.className = "competition";

    competition.textContent =
      [league.name, league.country]
        .filter(Boolean)
        .join(" • ") || "Futebol";

    const status = document.createElement("span");
    status.className = "match-status";

    status.textContent = statusLabel(
      fixture.status?.short,
      fixture.status?.elapsed
    );

    if (
      ["1H", "2H", "HT", "ET", "LIVE"].includes(
        fixture.status?.short
      )
    ) {
      status.classList.add("is-live");
    }

    top.append(competition, status);

    const teamLine = document.createElement("div");
    teamLine.className = "team-line";

    const home = makeTeam(
      teams.home?.name,
      teams.home?.logo
    );

    const away = makeTeam(
      teams.away?.name,
      teams.away?.logo,
      true
    );

    const score = document.createElement("strong");
    score.className = "score";

    score.textContent =
      goals.home == null && goals.away == null
        ? "VS"
        : `${goals.home ?? 0} × ${goals.away ?? 0}`;

    teamLine.append(home, score, away);

    const details = document.createElement("div");
    details.className = "match-details";

    const date = fixture.date
      ? new Date(fixture.date)
      : null;

    details.textContent =
      date && !Number.isNaN(date.getTime())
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
    statsButton.disabled = !fixture.id;

    statsButton.addEventListener("click", () => {
      loadStats(game, statsButton);
    });

    card.append(
      top,
      teamLine,
      details,
      statsButton
    );

    matches.appendChild(card);
  });
}

async function loadMatches() {
  if (loading) return;

  loading = true;

  refreshBtn.disabled = true;
  matches.innerHTML = "";

  showMessage("Buscando partidas...");

  let endpoint = "/api/fixtures?live=all";

  if (currentMode === "today") {
    endpoint = `/api/fixtures?date=${localDate()}`;
  }

  if (currentMode === "next") {
    endpoint = `/api/fixtures?date=${localDate(1)}`;
  }

  try {
    const response = await fetch(endpoint);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Não foi possível carregar os jogos."
      );
    }

    renderMatches(data.response || []);

    if ((data.response || []).length) {
      showMessage(
        `Dados atualizados • ${data.results ?? data.response.length} partida(s)`
      );
    }

  } catch (error) {
    matches.innerHTML = "";

    showMessage(
      `Não foi possível carregar as partidas. ${error.message}`,
      true
    );

  } finally {
    loading = false;
    refreshBtn.disabled = false;
  }
}

function ensureStatsModal() {
  let modal = document.getElementById("statsModal");

  if (modal) return modal;

  modal = document.createElement("div");

  modal.id = "statsModal";
  modal.className = "stats-modal";

  modal.innerHTML = `
    <section
      class="stats-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="statsTitle"
    >
      <div class="stats-heading">
        <div>
          <p class="eyebrow">BETLF • ANÁLISE</p>
          <h2 id="statsTitle">Estatísticas da partida</h2>
        </div>

        <button
          type="button"
          class="stats-close"
          aria-label="Fechar"
        >×</button>
      </div>

      <div class="stats-content" id="statsContent">
        <p>Carregando...</p>
      </div>
    </section>
  `;

  document.body.appendChild(modal);

  modal.querySelector(".stats-close").addEventListener(
    "click",
    () => modal.classList.remove("open")
  );

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.classList.remove("open");
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      modal.classList.remove("open");
    }
  });

  return modal;
}

async function loadStats(game, button) {
  const fixture = game?.fixture || {};
  const teams = game?.teams || {};
  const id = fixture.id;
  const status = fixture.status?.short;
  if (!id) return;

  const modal = ensureStatsModal();

  const content = modal.querySelector("#statsContent");
  const title = modal.querySelector("#statsTitle");

  title.textContent = "Estatísticas da partida";

  content.innerHTML = "<p>Carregando estatísticas...</p>";

  modal.classList.add("open");

  if (button) button.disabled = true;

  try {
    const isPreMatch =
      ["NS", "TBD"].includes(status) ||
      (fixture.date &&
       new Date(fixture.date) > new Date() &&
       !["FT", "AET", "PEN"].includes(status));

    if (isPreMatch) {
      title.textContent = "Retrospecto dos últimos 5 jogos";

      const response = await fetch(
        `/api/fixtures/${encodeURIComponent(id)}/form?homeTeamId=${teams.home?.id}&awayTeamId=${teams.away?.id}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao buscar retrospecto.");
      }

      const form = data.response || {};
      content.innerHTML = "";

      function showTeamForm(name, info) {
        const section = document.createElement("div");
        section.className = "stats-team-form";

        const title = document.createElement("h3");
        title.textContent = name;

        const summary = document.createElement("p");
        summary.textContent =
          `${info.played || 0} jogos | ` +
          `${info.wins || 0} vitórias | ` +
          `${info.draws || 0} empates | ` +
          `${info.losses || 0} derrotas`;

        const goals = document.createElement("p");
        goals.textContent =
          `Gols: ${info.goalsFor || 0} marcados e ` +
          `${info.goalsAgainst || 0} sofridos`;

        const points = document.createElement("p");
        points.textContent = `Pontos conquistados: ${info.points || 0}`;

        section.append(title, summary, goals, points);
        content.appendChild(section);
      }

      showTeamForm(teams.home?.name || "Mandante", form.home || {});
      showTeamForm(teams.away?.name || "Visitante", form.away || {});

      return;
    }

    title.textContent = "Estatísticas da partida";

    const response = await fetch(
      `/api/fixtures/${encodeURIComponent(id)}/statistics`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Erro ao buscar estatísticas."
      );
    }

    const teams = data.response || [];

    if (!teams.length) {
      content.innerHTML = `
        <p class="stats-empty">
          As estatísticas ainda não foram disponibilizadas
          para esta partida.
        </p>
      `;
      return;
    }

    const nomes = {
      "Expected Goals": "Gols esperados (xG)",
      "Expected Assists": "Assistências esperadas",
      "Total Shots": "Finalizações",
      "Shots": "Finalizações",
      "Shots on Target": "Chutes no alvo",
      "Shots on Goal": "Chutes no gol",
      "Corner Kicks": "Escanteios",
      "Ball Possession": "Posse de bola",
      "Fouls": "Faltas",
      "Yellow Cards": "Cartões amarelos",
      "Red Cards": "Cartões vermelhos",
      "Tackles": "Desarmes",
      "Offsides": "Impedimentos",
      "Saves": "Defesas",
      "Free Kicks": "Tiros livres",
      "Big Chances Created": "Grandes chances criadas",
      "Crosses": "Cruzamentos",
      "Key Passes": "Passes decisivos",
      "Long Passes": "Passes longos",
      "Attacks": "Ataques",
      "Dangerous Attacks": "Ataques perigosos"
    };

    const dados = teams.map(team => ({
      nome: team.team?.name || "Equipe",
      logo: team.team?.logo || "",
      stats: team.statistics || []
    }));

    content.innerHTML = "";

    const cabecalho = document.createElement("div");
    cabecalho.className = "stats-team-header";

    dados.forEach(team => {
      const item = document.createElement("div");
      item.className = "stats-team-name";

      const nome = document.createElement("strong");
      nome.textContent = team.nome;

      item.appendChild(nome);
      cabecalho.appendChild(item);
    });

    content.appendChild(cabecalho);

    const tipos = [
      ...new Set(
        dados.flatMap(team =>
          team.stats.map(stat => stat.type)
        )
      )
    ];

    if (!tipos.length) {
      content.innerHTML += `
        <p class="stats-empty">
          Não existem dados estatísticos disponíveis.
        </p>
      `;
      return;
    }

    tipos.forEach(tipo => {
      const linha = document.createElement("div");
      linha.className = "stats-compare-row";

      const valor1 = dados[0]?.stats.find(
        stat => stat.type === tipo
      )?.value;

      const valor2 = dados[1]?.stats.find(
        stat => stat.type === tipo
      )?.value;

      const esquerda = document.createElement("strong");
      esquerda.textContent = valor1 ?? "—";

      const nome = document.createElement("span");
      nome.textContent = nomes[tipo] || tipo;

      const direita = document.createElement("strong");
      direita.textContent = valor2 ?? "—";

      linha.append(
        esquerda,
        nome,
        direita
      );

      content.appendChild(linha);
    });

  } catch (error) {
    content.innerHTML = "";

    const errorText = document.createElement("p");

    errorText.className = "stats-empty";
    errorText.textContent = error.message;

    content.appendChild(errorText);

  } finally {
    if (button) button.disabled = false;
  }
}

tabs.forEach(tab => {
  tab.addEventListener("click", () => {
    if (tab.dataset.mode === currentMode) return;

    tabs.forEach(item => {
      item.classList.remove("active");
    });

    tab.classList.add("active");

    currentMode = tab.dataset.mode;

    loadMatches();
  });
});

refreshBtn.addEventListener("click", loadMatches);

// Atualização automática das partidas ao vivo
setInterval(() => {
  if (currentMode === "live" && !loading) {
    loadMatches();
  }
}, 60000);

// Inicia o aplicativo
loadMatches();
