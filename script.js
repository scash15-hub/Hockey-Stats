// Your deployed Google Apps Script Web App URL
const API =
  "https://script.google.com/macros/s/AKfycbzP2igHVNAG3-sUMzBpOq9Llzw2ZTR_dL4iKHDyjW-6vsAoFD7EUXO7qXI8Peh0zkJD/exec";

let selectedStat = "";
let selectedGame = "";
let players = [];
let gameStats = {};

// Make a JSONP request to Google Apps Script
function apiRequest(action, params = {}) {
  return new Promise((resolve, reject) => {
    const callbackName =
      "hockeyCallback_" + Date.now() + "_" +
      Math.random().toString(36).slice(2);

    const script = document.createElement("script");

    const query = new URLSearchParams({
      action,
      ...params,
      callback: callbackName
    });

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("The request timed out. Check your connection."));
    }, 15000);

    function cleanup() {
      clearTimeout(timeout);
      delete window[callbackName];
      script.remove();
    }

    window[callbackName] = function(response) {
      cleanup();

      if (!response.success) {
        reject(new Error(response.error || "Something went wrong."));
        return;
      }

      resolve(response.data);
    };

    script.onerror = function() {
      cleanup();
      reject(new Error("Could not connect to Google Apps Script."));
    };

    script.src = API + "?" + query.toString();
    document.body.appendChild(script);
  });
}

document.addEventListener("DOMContentLoaded", function() {
  loadGames();

  document.getElementById("gameDate").addEventListener("change", function() {
    selectedGame = this.value;
    loadPlayers();
  });

  document.querySelectorAll(".stat-button").forEach(button => {
    button.addEventListener("click", function() {
      document.querySelectorAll(".stat-button").forEach(item => {
        item.classList.remove("active");
      });

      this.classList.add("active");
      selectedStat = this.dataset.stat;

      document.getElementById("selectedStat").textContent =
        "Selected: " + this.textContent +
        ". Now tap a player's name.";
    });
  });
});

function showMessage(message, error = false) {
  const element = document.getElementById("message");
  element.textContent = message;
  element.className = error ? "message error" : "message";
}

function formatDate(date) {
  const parts = date.split("-");

  if (parts.length !== 3) return date;

  return Number(parts[1]) + "/" +
    Number(parts[2]) + "/" + parts[0];
}

async function loadGames() {
  try {
    showMessage("Loading games...");

    const dates = await apiRequest("getDates");
    const dropdown = document.getElementById("gameDate");

    dropdown.innerHTML = "";

    if (!dates || dates.length === 0) {
      dropdown.innerHTML = '<option value="">No games found</option>';
      showMessage("No game dates were found in your lineup.", true);
      return;
    }

    dropdown.innerHTML = '<option value="">Choose a game</option>';

    dates.forEach(date => {
      const option = document.createElement("option");
      option.value = date;
      option.textContent = formatDate(date);
      dropdown.appendChild(option);
    });

    showMessage("Games loaded. Select a game.");

  } catch (error) {
    showMessage(error.message, true);
  }
}

async function loadPlayers() {
  if (!selectedGame) {
    players = [];
    gameStats = {};
    document.getElementById("players").textContent =
      "Select a game to load the lineup.";
    document.getElementById("gameTotals").textContent =
      "Select a game to see stats.";
    return;
  }

  try {
    showMessage("Loading lineup...");

    const results = await Promise.all([
      apiRequest("getPlayers", { date: selectedGame }),
      apiRequest("getStats", { date: selectedGame })
    ]);

    players = results[0];
    gameStats = results[1] || {};

    renderPlayers();
    renderTotals();

    showMessage("Lineup loaded!");

  } catch (error) {
    showMessage(error.message, true);
  }
}

function renderPlayers() {
  const container = document.getElementById("players");
  container.innerHTML = "";

  if (!players.length) {
    container.textContent = "No players are marked Yes for this game.";
    return;
  }

  players.forEach(player => {
    const button = document.createElement("button");
    button.className = "player-button";

    const number = document.createElement("span");
    number.className = "player-number";
    number.textContent = "#" + player.number;

    button.appendChild(number);
    button.appendChild(document.createTextNode(player.name));

    button.addEventListener("click", function() {
      addStat(player);
    });

    container.appendChild(button);
  });
}

async function addStat(player) {
  if (!selectedGame) {
    showMessage("Please select a game first.", true);
    return;
  }

  if (!selectedStat) {
    showMessage("Please select a stat first.", true);
    return;
  }

  try {
    showMessage("Saving " + selectedStat + " for " + player.name + "...");

    await apiRequest("saveStat", {
      date: selectedGame,
      number: player.number,
      stat: selectedStat
    });

    // Reload the saved game stats after the entry is recorded.
    gameStats = await apiRequest("getStats", {
      date: selectedGame
    });

    renderTotals();
    showMessage(selectedStat.replace("_", " ") +
      " added for " + player.name + "!");

  } catch (error) {
    showMessage(error.message, true);
  }
}

function renderTotals() {
  const container = document.getElementById("gameTotals");
  container.innerHTML = "";

  const statNames = [
    ["PLUS", "Plus"],
    ["MINUS", "Minus"],
    ["HITS", "Hits"],
    ["SOG", "Shots on Goal"],
    ["MISSED", "Missed Shots"],
    ["SAVES", "Saves"],
    ["FACEOFFS", "Face-offs"],
    ["FO_WINS", "Face-off Wins"]
  ];

  const totals = {};

  statNames.forEach(item => {
    totals[item[0]] = 0;
  });

  Object.values(gameStats).forEach(player => {
    statNames.forEach(item => {
      totals[item[0]] += player[item[0]] || 0;
    });
  });

  statNames.forEach(item => {
    const box = document.createElement("div");
    box.className = "total-item";

    const label = document.createElement("span");
    label.textContent = item[1];

    const number = document.createElement("strong");
    number.textContent = totals[item[0]];

    box.appendChild(label);
    box.appendChild(number);
    container.appendChild(box);
  });
}