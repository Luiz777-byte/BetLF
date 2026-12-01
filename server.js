
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const API_KEY = process.env.HIGHLIGHTLY_API_KEY;
const API_URL = "https://soccer.highlightly.net";
const TIMEZONE = "America/Sao_Paulo";

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const cache = new Map();

function localDate(offset = 0) {
  const date = new Date();

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const values = {};
  parts.forEach(part => {
    values[part.type] = part.value;
  });

  const base = new Date(
    `${values.year}-${values.month}-${values.day}T12:00:00`
  );

  base.setDate(base.getDate() + offset);

  return [
    base.getFullYear(),
    String(base.getMonth() + 1).padStart(2, "0"),
    String(base.getDate()).padStart(2, "0")
  ].join("-");
}

async function highlightly(endpoint) {
  if (!API_KEY) {
    throw new Error(
      "HIGHLIGHTLY_API_KEY não configurada no Render."
    );
  }

  const cached = cache.get(endpoint);

  if (cached && Date.now() - cached.time < 30000) {
    return cached.data;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: {
      "x-rapidapi-key": API_KEY
    },
    signal: AbortSignal.timeout(15000)
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("A Highlightly retornou uma resposta inválida.");
  }

  if (!response.ok) {
    throw new Error(
      data.message ||
      data.error ||
      `Erro da Highlightly: HTTP ${response.status}`
    );
  }

  cache.set(endpoint, {
    time: Date.now(),
    data
  });

  return data;
}

function normalizeMatch(match) {
  const state = match.state || {};
  const description = state.description || "Unknown";

  const liveStates = [
    "First half",
    "Second half",
    "Half time",
    "Extra time",
    "Break time",
    "Penalties",
    "In progress",
    "Interrupted",
    "Suspended"
  ];

  const finishedStates = [
    "Finished",
    "Finished after penalties",
    "Finished after extra time",
    "Awarded"
  ];

  let short = "NS";

  if (liveStates.includes(description)) {
    short = "LIVE";
  } else if (finishedStates.includes(description)) {
    short = "FT";
  } else if (description === "Postponed") {
    short = "PST";
  } else if (description === "Cancelled") {
    short = "CANC";
  }

  const scoreText = state.score?.current || "";
  const scoreParts = scoreText.split("-");

  const homeGoals = scoreParts.length === 2
    ? Number(scoreParts[0].trim())
    : null;

  const awayGoals = scoreParts.length === 2
    ? Number(scoreParts[1].trim())
    : null;

  return {
    fixture: {
      id: match.id,
      date: match.date,
      timestamp: new Date(match.date).getTime() / 1000,
      status: {
        short,
        long: description,
        elapsed: state.clock ?? null
      },
      venue: {
        name: "Informação não disponível"
      }
    },

    league: {
      id: match.league?.id,
      name: match.league?.name || "Competição",
      country: match.country?.name || "",
      logo: match.league?.logo || ""
    },

    teams: {
      home: {
        id: match.homeTeam?.id,
        name: match.homeTeam?.name || "Time da casa",
        logo: match.homeTeam?.logo || ""
      },
      away: {
        id: match.awayTeam?.id,
        name: match.awayTeam?.name || "Visitante",
        logo: match.awayTeam?.logo || ""
      }
    },

    goals: {
      home: homeGoals,
      away: awayGoals
    }
  };
}

function getMatches(data) {
  return Array.isArray(data?.data) ? data.data : [];
}

app.get("/api/status", (req, res) => {
  res.json({
    status: "online",
    app: "BetLF",
    provider: "Highlightly",
    apiConfigured: Boolean(API_KEY)
  });
});

app.get("/api/fixtures", async (req, res) => {
  try {
    let matches = [];

    if (req.query.live === "all") {
      const date = localDate();

      const data = await highlightly(
        `/matches?date=${date}&timezone=${TIMEZONE}&limit=100&offset=0`
      );

      matches = getMatches(data)
        .filter(match => {
          const state = match.state?.description || "";

          return [
            "First half",
            "Second half",
            "Half time",
            "Extra time",
            "Break time",
            "Penalties",
            "In progress",
            "Interrupted",
            "Suspended"
          ].includes(state);
        });

    } else if (req.query.date) {
      const date = String(req.query.date);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
          error: "Data inválida. Use AAAA-MM-DD."
        });
      }

      const data = await highlightly(
        `/matches?date=${date}&timezone=${TIMEZONE}&limit=100&offset=0`
      );

      matches = getMatches(data);

    } else if (req.query.next) {
      const amount = Math.min(
        Math.max(parseInt(req.query.next, 10) || 20, 1),
        50
      );

      const dates = [localDate(), localDate(1)];

      const results = await Promise.all(
        dates.map(date =>
          highlightly(
            `/matches?date=${date}&timezone=${TIMEZONE}&limit=100&offset=0`
          )
        )
      );

      const now = Date.now();

      matches = results
        .flatMap(getMatches)
        .filter(match => {
          const state = match.state?.description || "";
          const time = new Date(match.date).getTime();

          return (
            time >= now &&
            ![
              "Finished",
              "Finished after penalties",
              "Finished after extra time",
              "Cancelled",
              "Awarded"
            ].includes(state)
          );
        })
        .sort((a, b) =>
          new Date(a.date) - new Date(b.date)
        )
        .slice(0, amount);

    } else {
      return res.status(400).json({
        error: "Informe live=all, date ou next."
      });
    }

    const response = matches.map(normalizeMatch);

    res.json({
      results: response.length,
      response
    });

  } catch (error) {
    console.error("Erro ao buscar partidas:", error.message);

    res.status(500).json({
      error: error.message
    });
  }
});
app.get("/api/fixtures/:id/form", async (req, res) => {
  try {
    const homeId = Number(req.query.homeTeamId);
    const awayId = Number(req.query.awayTeamId);

    if (!homeId || !awayId) {
      return res.status(400).json({
        error: "IDs dos times não informados."
      });
    }

    const [homeData, awayData] = await Promise.all([
      highlightly(`/last-five-games?teamId=${homeId}`),
      highlightly(`/last-five-games?teamId=${awayId}`)
    ]);

    function analyze(games, teamId) {
      const results = {
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        matches: []
      };

      (Array.isArray(games) ? games : []).slice(0, 5).forEach(game => {
        const score = game.state?.score?.current || "";
        const parts = score.split("-").map(Number);

        if (parts.length !== 2 || parts.some(n => !Number.isFinite(n))) {
          return;
        }

        const isHome = Number(game.homeTeam?.id) === teamId;
        const scored = isHome ? parts[0] : parts[1];
        const conceded = isHome ? parts[1] : parts[0];

        results.goalsFor += scored;
        results.goalsAgainst += conceded;

        let result = "D";

        if (scored > conceded) {
          results.wins++;
          result = "V";
        } else if (scored === conceded) {
          results.draws++;
          result = "E";
        } else {
          results.losses++;
        }

        results.matches.push({
          opponent: isHome
            ? game.awayTeam?.name
            : game.homeTeam?.name,
          score,
          result,
          date: game.date
        });
      });

      results.points = results.wins * 3 + results.draws;
      results.played = results.matches.length;

      return results;
    }

    res.json({
      results: 2,
      response: {
        home: analyze(homeData, homeId),
        away: analyze(awayData, awayId)
      }
    });

  } catch (error) {
    console.error("Erro no retrospecto:", error.message);

    res.status(500).json({
      error: error.message
    });
  }
});
app.get("/api/fixtures/:id/statistics", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        error: "ID da partida inválido."
      });
    }

    const data = await highlightly(`/statistics/${id}`);

    const statistics = Array.isArray(data) ? data : [];

    const response = statistics.map(item => ({
      team: {
        id: item.team?.id,
        name: item.team?.name || "Equipe",
        logo: item.team?.logo || ""
      },

      statistics: (item.statistics || []).map(stat => ({
        type: stat.displayName || "Estatística",
        value: stat.value
      }))
    }));

    res.json({
      results: response.length,
      response
    });

  } catch (error) {
    console.error("Erro nas estatísticas:", error.message);

    res.status(500).json({
      error: error.message
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BetLF online na porta ${PORT}`);
  console.log(
    `Highlightly configurada: ${Boolean(API_KEY)}`
  );
});
