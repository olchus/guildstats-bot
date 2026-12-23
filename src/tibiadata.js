const axios = require("axios");

// GS-02: stan exp gildii z TibiaData (lista gildii + highscores z filtrem profesji).
// Źródło i limity: docs/data-source.md.

const USER_AGENT = "guildstats-bot (+https://github.com/olchus/guildstats-bot)";
const REQUEST_TIMEOUT_MS = 25000;
const MAX_TRIES = 3;
// dev.tibiadata.com: 1 zapytanie na sekundę, 400 na godzinę.
const DEV_MIN_INTERVAL_MS = 1100;
// Ranking ma 20 stron (top 1000). Górna granica niezależna od odpowiedzi API.
const MAX_PAGES = 20;
const LEVEL_MARGIN = 1;

const CATEGORY_BY_KEYWORD = [
  ["knight", "knights"],
  ["paladin", "paladins"],
  ["sorcerer", "sorcerers"],
  ["druid", "druids"],
  ["monk", "monks"],
];

function vocationCategory(vocation) {
  const normalized = String(vocation ?? "").toLowerCase();
  const match = CATEGORY_BY_KEYWORD.find(([keyword]) => normalized.includes(keyword));
  return match ? match[1] : null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Po wyczerpaniu limitu godzinowego nie pytamy dev.tibiadata.com przez godzinę.
const HOURLY_BLOCK_MS = 60 * 60 * 1000;

// Wspólny dla wszystkich pobrań w procesie (GS-03): odstęp między zapytaniami
// do dev.tibiadata.com i blokada po wyczerpaniu limitu godzinowego.
const devThrottle = {
  lastRequestAt: Number.NEGATIVE_INFINITY,
  blockedUntil: 0,

  assertNotBlocked() {
    if (Date.now() < this.blockedUntil) {
      const until = new Date(this.blockedUntil).toISOString();
      throw new Error(`[tibiadata] Hourly request limit of dev.tibiadata.com is exhausted. No requests until ${until}.`);
    }
  },

  async beforeRequest() {
    this.assertNotBlocked();
    const waitMs = this.lastRequestAt + DEV_MIN_INTERVAL_MS - Date.now();
    if (waitMs > 0) await sleep(waitMs);
    this.lastRequestAt = Date.now();
  },

  afterResponse(response) {
    const remaining = response?.headers?.["x-ratelimit-remaining-hour"];
    if (response?.status === 429 || (remaining !== undefined && Number(remaining) <= 0)) {
      this.blockedUntil = Date.now() + HOURLY_BLOCK_MS;
    }
  },
};

function resetThrottle() {
  devThrottle.lastRequestAt = Number.NEGATIVE_INFINITY;
  devThrottle.blockedUntil = 0;
}

async function getJson(url, label, throttle = null) {
  let lastErr = null;

  for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
    if (throttle) await throttle.beforeRequest();

    try {
      const response = await axios.get(url, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        validateStatus: () => true,
      });
      if (throttle) throttle.afterResponse(response);

      if (response.status === 200) return response.data;
      if (response.status === 429) {
        // Ponawianie tylko pogorszyłoby sprawę.
        throw new Error(`${label} failed with HTTP 429: request limit exceeded (${url})`);
      }
      lastErr = new Error(`${label} failed with HTTP ${response.status} (${url})`);
    } catch (error) {
      if (/HTTP 429/.test(error.message)) throw error;
      lastErr = new Error(`${label} failed: ${error.message} (${url})`);
    }

    if (attempt < MAX_TRIES) await sleep(1000 * attempt);
  }

  throw lastErr;
}

async function fetchGuildMembers({ apiUrl, guildName }) {
  const url = `${apiUrl}/guild/${encodeURIComponent(guildName)}`;
  const data = await getJson(url, "[tibiadata] guild request");
  const members = data?.guild?.members;

  if (!Array.isArray(members)) {
    throw new Error(`[tibiadata] Guild response is missing guild.members (${url})`);
  }
  if (!members.length) {
    throw new Error(`[tibiadata] Guild "${guildName}" has no members. Check the guild name (${url})`);
  }

  for (const member of members) {
    if (typeof member?.name !== "string" || !member.name.trim() || !Number.isFinite(member.level)) {
      throw new Error(`[tibiadata] Guild member without a valid name or level: ${JSON.stringify(member)} (${url})`);
    }
  }

  return members.map((member) => ({
    name: member.name,
    level: member.level,
    vocation: member.vocation,
    exp: null,
  }));
}

// Uzupełnia exp członków jednej kategorii, strona po stronie, aż znajdzie wszystkich
// albo ranking zejdzie poniżej najniższego poziomu szukanych członków.
async function fillCategoryExp({ devUrl, worldName, category, members, throttle }) {
  const pending = new Map(members.map((member) => [member.name.toLowerCase(), member]));

  for (let page = 1; pending.size > 0 && page <= MAX_PAGES; page += 1) {
    const url = `${devUrl}/highscores/${encodeURIComponent(worldName)}/experience/${category}/${page}`;
    const label = `[tibiadata] highscores ${category} page ${page}`;
    const data = await getJson(url, label, throttle);
    const list = data?.highscores?.highscore_list;

    if (!Array.isArray(list)) {
      throw new Error(`${label}: response is missing highscores.highscore_list (${url})`);
    }
    if (list.some((row) => !Number.isFinite(row?.level))) {
      throw new Error(`${label}: a row has no numeric level (${url})`);
    }

    for (const row of list) {
      const member = pending.get(String(row.name).toLowerCase());
      if (member) {
        if (!Number.isFinite(row.value)) {
          throw new Error(`${label}: row for "${row.name}" has no numeric value (${url})`);
        }
        member.exp = row.value;
        pending.delete(member.name.toLowerCase());
      }
    }

    if (!pending.size || !list.length) break;

    const totalPages = data.highscores.highscore_page?.total_pages;
    if (!Number.isFinite(totalPages)) {
      throw new Error(`${label}: response is missing highscores.highscore_page.total_pages (${url})`);
    }
    const lowestOnPage = Math.min(...list.map((row) => row.level));
    const lowestPending = Math.min(...[...pending.values()].map((member) => member.level));
    // Margines 1 poziomu: lista gildii (cache 2 min) może być świeższa niż ranking (cache 15 min).
    if (page >= totalPages || lowestOnPage < lowestPending - LEVEL_MARGIN) break;
  }
}

async function fetchGuildSnapshot({ apiUrl, devUrl, guildName, worldName }) {
  // W czasie blokady nie pytamy nawet o listę gildii: bez rankingu i tak nie będzie tabeli.
  devThrottle.assertNotBlocked();
  const members = await fetchGuildMembers({ apiUrl, guildName });

  const byCategory = new Map();
  for (const member of members) {
    const category = vocationCategory(member.vocation);
    if (!category) continue;
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category).push(member);
  }

  for (const [category, categoryMembers] of byCategory) {
    await fillCategoryExp({ devUrl, worldName, category, members: categoryMembers, throttle: devThrottle });
  }

  return { fetchedAt: new Date(), members };
}

module.exports = {
  fetchGuildSnapshot,
  __testing: { vocationCategory, resetThrottle },
};
