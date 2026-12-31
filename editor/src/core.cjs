// What the extension does, without any editor API, so it can be tested in plain Node.
// Every change to Codex or Claude Code goes through the CLI's own main(): the extension
// never edits their files itself, so the panel and `npx @oceantoken/cli` always agree.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const AGENTS = ["codex", "claude-code"];
const API_BASE = "https://api.oceantoken.ai";

/** The packaged copy, or the CLI next to this folder when running from the repository. */
function cliRoot(root = path.join(__dirname, "..")) {
  const packaged = path.join(root, "vendor", "cli");
  return fs.existsSync(packaged) ? packaged : path.join(root, "..", "cli");
}
const load = (file) => import(pathToFileURL(path.join(cliRoot(), "src", file)).href);

/** Only https, or a server on this machine: the key is sent to this address. */
function safeApiBase(value) {
  try {
    const u = new URL(String(value || API_BASE));
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) || u.hostname.endsWith(".localhost");
    if (u.username || u.password) return API_BASE;
    if (u.protocol === "https:" || (u.protocol === "http:" && local)) return u.origin;
  } catch {
    // fall through
  }
  return API_BASE;
}

function createCore({ home = os.homedir(), env = process.env, apiBase = () => API_BASE, deps = {} } = {}) {
  const base = () => safeApiBase(apiBase());

  async function run(argv) {
    const { main } = await load("cli.js");
    const out = [];
    const err = [];
    const code = await main(argv, { ...deps, home, env, print: (l) => out.push(l), printErr: (l) => err.push(l) });
    return { code, out: out.join("\n"), err: err.join("\n") };
  }

  async function status() {
    const res = await run(["status", "--json"]);
    // `other`: the agent runs on some other gateway or key, so the panel must not call it the user's plan.
    return JSON.parse(res.out).map((a) => ({ ...a, other: !a.oceantoken && !a.detail.startsWith("its own sign-in") }));
  }

  /** The key a switch would reuse. It never leaves the extension host. */
  async function savedKey(agent) {
    const [{ keptKey }, { findClient }] = await Promise.all([load("lib/kept-keys.js"), load("clients/index.js")]);
    const fromConfig = findClient(agent)?.savedKey?.({ env, path: (...p) => path.join(home, ...p) });
    return fromConfig || keptKey(home, agent) || null;
  }
  /** One key serves both agents: pasted once for Codex, not asked again for Claude Code. */
  async function anyKey(agent) {
    for (const a of [agent, ...AGENTS.filter((x) => x !== agent)]) {
      const key = await savedKey(a);
      if (key) return key;
    }
    return null;
  }

  async function switchTo(agent, on, { key, model } = {}) {
    if (!AGENTS.includes(agent)) throw new Error("unknown agent");
    const argv = [on ? "use" : "unuse", agent, "--json"];
    if (on) {
      const k = key || (await anyKey(agent));
      if (!k) return { ok: false, needsKey: true };
      // argv of an in-process call, not of a program: the key is never on a command line.
      argv.push(`--api-key=${k}`, `--api-base=${base()}`);
      if (model) argv.push(`--model=${model}`);
    }
    const res = await run(argv);
    let report = null;
    try {
      report = JSON.parse(res.out);
    } catch {
      return { ok: false, error: res.err || "failed" };
    }
    const failed = report.steps.find((s) => s.status === "failed");
    return {
      ok: res.code === 0 && !failed && report.result !== "incomplete",
      rejected: failed?.name === "API key",
      error: failed?.detail ?? (report.result === "incomplete" ? report.next.join("\n") : null),
      report,
    };
  }

  async function get(url, key, method = "GET") {
    const res = await (deps.fetchImpl ?? fetch)(base() + url, {
      method,
      headers: { Accept: "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /** Available balance in dollars, or null when there is no key or it cannot be read. */
  async function balance() {
    const key = await anyKey("codex");
    if (!key) return null;
    try {
      const s = await get("/oceantoken/billing/summary", key, "POST");
      const n = Number(s?.payer?.available ?? s?.available ?? s?.balance);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  }

  return { status, switchTo, balance, hasKey: async (a) => Boolean(await anyKey(a)) };
}

/** A link from the website may only name an agent. It never carries a key, a model or an address. */
function parseLink(pathname, query) {
  const agent = new URLSearchParams(query).get("agent");
  const action = String(pathname).replace(/^\/+|\/+$/g, "");
  if (!["use", "unuse"].includes(action) || !AGENTS.includes(agent)) return null;
  return { on: action === "use", agent };
}

module.exports = { AGENTS, API_BASE, createCore, parseLink, safeApiBase };
