import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    addDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    serverTimestamp,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// FIREBASE CONFIG
const firebaseConfig = {
    apiKey: "AIzaSyBER6OWVqqZ8oZy3rNyTseIF49F9OJnCLc",
    authDomain: "bgmi-rooms-30994.firebaseapp.com",
    projectId: "bgmi-rooms-30994",
    storageBucket: "bgmi-rooms-30994.firebasestorage.app",
    messagingSenderId: "500227257148",
    appId: "1:500227257148:web:3c7468cf872c8c388ee439",
    measurementId: "G-ZTW8Z408QH"
};

const ADMIN_UID = "nqtU3fDFa6e0VhUJ16XBy2Zbw223";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const results = collection(db, "playerResults");

const $ = id => document.getElementById(id);
const editor = $("editor");

let records = [];
let editingId = null;
let isAdmin = false;

// HELPERS
const esc = value =>
    String(value || "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[c]);

const sum = (list, key) =>
    list.reduce((n, r) => n + (Number(r[key]) || 0), 0);

const card = (label, value) =>
    `<div><b>${esc(value)}</b>${esc(label)}</div>`;

const say = message => {
    $("message").textContent = message;
};

function getTime(record) {
    if (record.createdAt &&
        typeof record.createdAt.toMillis === "function") {
        return record.createdAt.toMillis();
    }
    return 0;
}

function groupBy(key) {
    const groups = new Map();

    for (const record of records) {
        const value = record[key] || "Unknown";

        if (!groups.has(value)) {
            groups.set(value, []);
        }

        groups.get(value).push(record);
    }

    return [...groups];
}

function dateOf(list) {
    const times = list.map(getTime).filter(Boolean);

    if (!times.length) return "Saving…";

    return new Date(Math.min(...times)).toLocaleDateString("en-IN", {
        dateStyle: "medium"
    });
}

// RATIO CALCULATION
function ratio(kills, value) {
    if (value === 0) {
        return kills > 0 ? "∞" : "0.00";
    }

    return (kills / value).toFixed(2);
}

// TOP 5 LEADERBOARD
function renderTop5() {
    const container = $("top5Leaderboard");

    if (!container) return;

    const players = {};

    records.forEach(r => {
        const name = String(r.playerName || "").trim();

        if (!name) return;

        const key = name.toLowerCase();

        if (!players[key]) {
            players[key] = {
                name: name,
                kills: 0
            };
        }

        players[key].kills += Number(r.kills) || 0;
    });

    const top5 = Object.values(players)
        .sort((a, b) => b.kills - a.kills)
        .slice(0, 5);

    container.innerHTML = top5.map((p, i) => `
        <div class="top-player">
            <h3>#${i + 1}</h3>
            <strong>${esc(p.name)}</strong>
            <div class="kills">${p.kills}</div>
            <small>TOTAL KILLS</small>
        </div>
    `).join("") || "<p>No player results yet.</p>";
}

// RENDER RESULTS TABLE
function renderTable() {
    renderTop5();

    const match = $("filter").value;

    // INDIVIDUAL MATCH
    if (match) {
        const list = records
            .filter(r => r.matchName === match)
            .sort((a, b) =>
                (Number(b.kills) || 0) - (Number(a.kills) || 0) ||
                (Number(b.damage) || 0) - (Number(a.damage) || 0)
            );

        let rank = 0;

        $("rows").innerHTML = list.map((r, i) => {
            if (!i ||
                Number(r.kills) !== Number(list[i - 1].kills)) {
                rank = i + 1;
            }

            const kills = Number(r.kills) || 0;
            const deaths = Number(r.deaths) || 0;
            const rounds = Number(r.roundsPlayed) || 0;

            return `
                <tr>
                    <td>#${rank}</td>
                    <td>
                        ${esc(r.playerName)}
                        <small>${esc(r.matchName)}</small>
                    </td>
                    <td>${kills}</td>
                    <td>${Number(r.damage) || 0}</td>
                    <td>${Number(r.assists) || 0}</td>
                    <td>${Number(r.roundWins) || 0}</td>
                    <td>${deaths}</td>
                    <td>${ratio(kills, deaths)}</td>
                    <td>${ratio(kills, rounds)}</td>
                    <td>${kills.toFixed(2)}</td>
                    <td>
                        <span class="${r.result === "WIN" ? "WIN" : "LOSS"}">
                            ${esc(r.result)}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");

        $("state").textContent = list.length ?
            "" :
            "No results published yet.";

        return;
    }

    // ALL MATCHES: COMBINE PLAYER STATISTICS
    const playerGroups = new Map();

    records.forEach(r => {
        const name = String(r.playerName || "").trim();
        const key = name.toLowerCase();

        if (!name) return;

        if (!playerGroups.has(key)) {
            playerGroups.set(key, {
                playerName: name,
                kills: 0,
                deaths: 0,
                damage: 0,
                assists: 0,
                roundWins: 0,
                roundsPlayed: 0,
                wins: 0,
                losses: 0,
                matches: new Set()
            });
        }

        const p = playerGroups.get(key);

        p.kills += Number(r.kills) || 0;
        p.deaths += Number(r.deaths) || 0;
        p.damage += Number(r.damage) || 0;
        p.assists += Number(r.assists) || 0;
        p.roundWins += Number(r.roundWins) || 0;
        p.roundsPlayed += Number(r.roundsPlayed) || 0;

        p.matches.add(r.matchName || "Unknown");

        if (r.result === "WIN") p.wins++;
        if (r.result === "LOSS") p.losses++;
    });

    const list = [...playerGroups.values()].sort((a, b) =>
        b.kills - a.kills || b.damage - a.damage
    );

    $("rows").innerHTML = list.map((p, i) => {
        const matchCount = p.matches.size;

        return `
            <tr>
                <td>#${i + 1}</td>
                <td>
                    ${esc(p.playerName)}
                    <small>
                        ${matchCount} matches |
                        ${p.wins} WIN, ${p.losses} LOSS
                    </small>
                </td>
                <td>${p.kills}</td>
                <td>${p.damage}</td>
                <td>${p.assists}</td>
                <td>${p.roundWins}</td>
                <td>${p.deaths}</td>
                <td>${ratio(p.kills, p.deaths)}</td>
                <td>${ratio(p.kills, p.roundsPlayed)}</td>
                <td>
                    ${matchCount
                        ? (p.kills / matchCount).toFixed(2)
                        : "0.00"}
                </td>
                <td>
                    <span class="${p.wins >= p.losses ? "WIN" : "LOSS"}">
                        ${p.wins} WIN / ${p.losses} LOSS
                    </span>
                </td>
            </tr>
        `;
    }).join("");

    $("state").textContent = list.length ?
        "" :
        "No results published yet.";
}

// RENDER WEBSITE
function render() {
    const matches = groupBy("matchName").sort((a, b) =>
        b[0].localeCompare(a[0], undefined, { numeric: true })
    );

    const players = new Set(
        records.map(r =>
            String(r.playerName || "").trim().toLowerCase()
        ).filter(Boolean)
    ).size;

    const selected = $("filter").value;

    $("filter").innerHTML =
        `<option value="">All matches</option>` +
        matches.map(([name]) =>
            `<option value="${esc(name)}">${esc(name)}</option>`
        ).join("");

    $("filter").value = matches.some(([name]) => name === selected) ?
        selected :
        "";

    renderTable();

    // MATCH HISTORY
    $("matches").innerHTML = matches.map(([name, list]) => {
        const wins = list.filter(r => r.result === "WIN").length;

        return `
            <button data-match="${esc(name)}">
                <b>${esc(name)}</b>
                ${list.length} player records<br>
                ${sum(list, "kills")} kills<br>
                ${sum(list, "damage")} damage<br>
                ${wins} WIN, ${list.length - wins} LOSS
                <small>${dateOf(list)}</small>
            </button>
        `;
    }).join("") || "<p>No matches yet.</p>";

    const latest = records.length ?
        dateOf([
            records.reduce((a, b) =>
                getTime(b) > getTime(a) ? b : a
            )
        ]) :
        "None";

    $("info").innerHTML =
        card("Status",
            records.length ? "Results published" : "Awaiting results") +
        card("Matches", matches.length) +
        card("Participating players", players) +
        card("Latest entry", latest);

    // OVERALL DASHBOARD STATS
    $("stats").innerHTML =
        card("Total players", players) +
        card("Match records", records.length) +
        card("Total kills", sum(records, "kills")) +
        card("Total deaths", sum(records, "deaths")) +
        card("Total damage", sum(records, "damage")) +
        card("Total assists", sum(records, "assists")) +
        card("Total round wins", sum(records, "roundWins")) +
        card("Total rounds played", sum(records, "roundsPlayed"));

    // PLAYER LIST
    const playerGroups = new Map();

    records.forEach(r => {
        const name = String(r.playerName || "").trim();
        const key = name.toLowerCase();

        if (!name) return;

        if (!playerGroups.has(key)) {
            playerGroups.set(key, {
                name,
                kills: 0,
                deaths: 0,
                rounds: 0,
                matches: new Set()
            });
        }

        const p = playerGroups.get(key);

        p.kills += Number(r.kills) || 0;
        p.deaths += Number(r.deaths) || 0;
        p.rounds += Number(r.roundsPlayed) || 0;
        p.matches.add(r.matchName || "Unknown");
    });

    $("playerList").innerHTML = [...playerGroups.values()].map(p => `
        <div class="item">
            <span>
                ${esc(p.name)}
                <small>
                    ${p.matches.size} matches |
                    ${p.kills} kills |
                    ${p.deaths} deaths |
                    K/D ${ratio(p.kills, p.deaths)} |
                    ${ratio(p.kills, p.rounds)} kills/round |
                    ${(p.kills / p.matches.size).toFixed(2)} kills/match
                </small>
            </span>
        </div>
    `).join("") || "<p>No players yet.</p>";

    // MATCH MANAGEMENT
    $("matchList").innerHTML = matches.map(([name, list]) => `
        <div class="item">
            <span>
                ${esc(name)}
                <small>${list.length} records</small>
            </span>
            <button data-rename="${esc(name)}">Rename</button>
            <button data-remove="${esc(name)}">Delete match</button>
        </div>
    `).join("") || "<p>Add a result to create a match.</p>";

    // RECORD MANAGEMENT
    $("recordList").innerHTML = records.map(r => `
        <div class="item">
            <span>
                ${esc(r.playerName)}
                <small>
                    ${esc(r.matchName)},
                    ${Number(r.kills) || 0} kills,
                    ${Number(r.deaths) || 0} deaths
                </small>
            </span>
            <button data-edit="${r.id}">Edit</button>
            <button data-delete="${r.id}">Delete</button>
        </div>
    `).join("");
}

// LIVE FIRESTORE RESULTS
onSnapshot(results, snapshot => {
    records = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
    }));

    render();

}, error => {
    console.error(error);
    $("state").textContent = `Database error: ${error.code}`;
});

// ADMIN LOGIN STATUS
onAuthStateChanged(auth, async user => {
    isAdmin = !!user && user.uid === ADMIN_UID;

    $("dashboard").hidden = !isAdmin;
    $("login").hidden = isAdmin;

    if (isAdmin) {
        say("Logged in as administrator.");
    } else if (user) {
        await signOut(auth);
        say("This account is not allowed to use the admin dashboard.");
    }
});

// LOGIN
$("login").addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.target;
    say("Logging in…");

    try {
        await signInWithEmailAndPassword(
            auth,
            form.elements.email.value,
            form.elements.password.value
        );

        form.reset();

    } catch (error) {
        const messages = {
            "auth/invalid-credential": "Wrong email or password.",
            "auth/too-many-requests": "Too many attempts. Wait and try again.",
            "auth/network-request-failed": "Check your internet connection.",
            "auth/unauthorized-domain": "Add this domain under Firebase Authorized domains."
        };

        say(messages[error.code] || `Login failed (${error.code}).`);
    }
});

// LOGOUT
$("logout").addEventListener("click", async() => {
    await signOut(auth);
    resetEditor();
    say("Logged out.");
});

// DASHBOARD TABS
function showTab(name) {
    document.querySelectorAll("[data-panel]").forEach(el => {
        el.hidden = el.dataset.panel !== name;
    });

    document.querySelectorAll("[data-tab]").forEach(el => {
        el.classList.toggle("active", el.dataset.tab === name);
    });
}

function resetEditor() {
    editingId = null;
    editor.reset();
    $("save").textContent = "Save result";
    $("cancel").hidden = true;
}

// DATABASE WRITE HELPER
async function write(action, success) {
    say("Saving…");

    try {
        await action();
        say(success);
        return true;

    } catch (error) {
        say(`Not saved (${error.code || error.message}).`);
        return false;
    }
}

// ADD OR EDIT RESULT
editor.addEventListener("submit", async e => {
    e.preventDefault();

    const f = editor.elements;

    const data = {
        playerName: f.playerName.value.trim(),
        matchName: f.matchName.value.trim(),
        result: f.result.value
    };

    const numberFields = [
        "kills",
        "damage",
        "assists",
        "roundWins",
        "deaths",
        "roundsPlayed"
    ];

    for (const key of numberFields) {
        data[key] = Number(f[key].value);
    }

    if (!data.playerName || !data.matchName) {
        return say("Enter player name and match name.");
    }

    for (const key of numberFields) {
        if (!Number.isInteger(data[key]) || data[key] < 0) {
            return say(`Enter a valid ${key}.`);
        }
    }

    $("save").disabled = true;

    const id = editingId;

    const ok = await write(
        () => id ?
        updateDoc(doc(db, "playerResults", id), data) :
        addDoc(results, {
            ...data,
            createdAt: serverTimestamp()
        }),
        id ? "Result updated." : "Result saved."
    );

    $("save").disabled = false;

    if (ok) resetEditor();
});

$("cancel").addEventListener("click", resetEditor);
$("filter").addEventListener("change", renderTable);

// DASHBOARD BUTTONS
document.addEventListener("click", async e => {
    const button = e.target.closest("button");

    if (!button) return;

    const { tab, match, edit, rename, remove } = button.dataset;
    const removeId = button.dataset.delete;

    if (tab) showTab(tab);

    if (match !== undefined) {
        $("filter").value = match;
        renderTable();
        $("results").scrollIntoView();
    }

    if (!isAdmin) return;

    // EDIT RESULT
    if (edit) {
        const r = records.find(x => x.id === edit);
        if (!r) return;

        editingId = edit;

        const keys = [
            "playerName",
            "matchName",
            "kills",
            "damage",
            "assists",
            "roundWins",
            "deaths",
            "roundsPlayed",
            "result"
        ];

        for (const key of keys) {
            editor.elements[key].value =
                r[key] !== undefined ? r[key] : "";
        }

        $("save").textContent = "Save changes";
        $("cancel").hidden = false;
        editor.scrollIntoView();
    }

    // DELETE RESULT
    if (removeId && confirm("Delete this result?")) {
        const ok = await write(
            () => deleteDoc(doc(db, "playerResults", removeId)),
            "Result deleted."
        );

        if (ok && editingId === removeId) {
            resetEditor();
        }
    }

    // RENAME OR DELETE MATCH
    if (rename !== undefined || remove !== undefined) {
        const name = rename !== undefined ? rename : remove;

        let newName = null;

        if (rename !== undefined) {
            const entered = prompt("New match name", name);

            if (entered === null) return;

            newName = entered.trim().slice(0, 60);

            if (!newName) return;
        }

        if (remove !== undefined) {
            if (!confirm(`Delete "${name}" and all its results?`)) {
                return;
            }
        }

        const batch = writeBatch(db);

        records.filter(r => r.matchName === name).forEach(r => {
            const ref = doc(db, "playerResults", r.id);

            if (newName) {
                batch.update(ref, { matchName: newName });
            } else {
                batch.delete(ref);
            }
        });

        await write(
            () => batch.commit(),
            newName ? "Match renamed." : "Match deleted."
        );
    }
});

// INITIAL DASHBOARD TAB
showTab("overview");

// CHATGPT AI BULK RESULTS IMPORT
$("importAI").addEventListener("click", async() => {
    const output = $("importMessage");
    const button = $("importAI");

    if (!isAdmin) {
        output.textContent = "Admin login required.";
        return;
    }

    try {
        const raw = $("aiJson").value.trim();

        if (!raw) {
            throw new Error("Paste ChatGPT JSON first.");
        }

        const data = JSON.parse(raw);

        if (!data.matchName ||
            typeof data.matchName !== "string" ||
            !Array.isArray(data.players) ||
            data.players.length === 0
        ) {
            throw new Error("Invalid JSON or no players found.");
        }

        if (data.players.length > 490) {
            throw new Error("Maximum 490 players per import.");
        }

        const matchName = data.matchName.trim().slice(0, 60);

        if (!matchName) {
            throw new Error("Enter a valid match name.");
        }

        const numberFields = [
            "kills",
            "damage",
            "assists",
            "roundWins",
            "deaths",
            "roundsPlayed"
        ];

        // VALIDATE ALL PLAYERS BEFORE IMPORT
        for (const p of data.players) {
            const playerName = String(p.playerName || "").trim();

            if (!playerName || playerName.length > 32) {
                throw new Error("Invalid player name.");
            }

            for (const key of numberFields) {
                if (!Number.isInteger(p[key]) || p[key] < 0) {
                    throw new Error(`Invalid ${key} for ${playerName}.`);
                }
            }

            if (!["WIN", "LOSS"].includes(p.result)) {
                throw new Error(`Invalid result for ${playerName}.`);
            }
        }

        button.disabled = true;
        output.textContent = "Importing results…";

        const batch = writeBatch(db);

        for (const p of data.players) {
            const playerData = {
                playerName: String(p.playerName).trim(),
                matchName,
                kills: p.kills,
                damage: p.damage,
                assists: p.assists,
                roundWins: p.roundWins,
                deaths: p.deaths,
                roundsPlayed: p.roundsPlayed,
                result: p.result,
                createdAt: serverTimestamp()
            };

            batch.set(doc(results), playerData);
        }

        await batch.commit();

        output.textContent =
            `Success! ${data.players.length} player results imported.`;

        $("aiJson").value = "";

    } catch (error) {
        output.textContent = "Import failed: " + error.message;

    } finally {
        button.disabled = false;
    }
});