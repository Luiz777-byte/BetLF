const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_FOOTBALL_KEY;

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const cache = new Map();

async function footballAPI(endpoint) {
  if (!API_KEY) {
    throw new Error("API_FOOTBALL_KEY não configurada no Render.");
  }

  const cached = cache.get(endpoint);

  if (cached && Date.now() - cached.time < 30000) {
    return cached.data;
  }

  const response = await fetch(
    `https://v3.football.api-sports.io/${endpoint}`,
    {
      headers: {
        "x-apisports-key": API_KEY
      },
      signal: AbortSignal.timeout(12000)
    }
  );

  if (!response.ok) {
    throw new Error(`Erro na API de futebol: ${response.status}`);
  }

  const data = await response.json();

  if (data.errors && Object.keys(data.errors).length > 0) {
    throw new Error(JSON.stringify(data.errors));
  }

  cache.set(endpoint, {
    time: Date.now(),
    data
  });

  return data;
}

app.get("/api/status", (req, res) => {
  res.json({
    status: "online",
    app: "BetLF",
    apiConfigured: Boolean(API_KEY)
  });
});

app.get("/api/fixtures", async (req, res) => {
  try {
    let endpoint;

    if (req.query.live === "all") {
      endpoint = "fixtures?live=all";
    } else if (req.query.date) {
      endpoint = `fixtures?date=${encodeURIComponent(req.query.date)}`;
    } else if (req.query.next) {
      const amount = Math.min(
        Math.max(parseInt(req.query.next, 10) || 10, 1),
        50
      );
      endpoint = `fixtures?next=${amount}`;
    } else {
      return res.status(400).json({
        error: "Informe live=all, date ou next."
      });
    }

    const data = await footballAPI(endpoint);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/fixtures/:id/statistics", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID inválido." });
    }

    const data = await footballAPI(`fixtures/statistics?fixture=${id}`);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BetLF online na porta ${PORT}`);
});
