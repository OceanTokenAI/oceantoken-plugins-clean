const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createCore, parseLink, safeApiBase, API_BASE } = require("../src/core.cjs");
const { panelHtml } = require("../src/panel.cjs");
const { en, zh, pick } = require("../src/text.cjs");

const KEY = "sk-TestKey1234567890abcdef";
const TOML = 'model = "gpt-5.5"\n\n[mcp_servers.mine]\nurl = "https://mine.example"\n';

function setup({ status = 200, available = 12.5 } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "ot-editor-"));
  const file = path.join(home, ".codex", "config.toml");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, TOML);
  const seen = [];
  const calls = [];
  const core = createCore({
    home,
    env: { PATH: "/nonexistent" },
    deps: {
      appEngines: [],
      whichImpl: () => null,
      runner: async (cmd, args) => (calls.push([cmd, ...args]), { code: 0, stdout: "", stderr: "" }),
      fetchImpl: async (url, init) => {
        seen.push(String(url));
        return { ok: status === 200, status, json: async () => (String(url).includes("billing") ? { payer: { available } } : { data: [] }) };
      },
    },
  });
  return { core, file, seen, calls };
}
const on = async (core, agent) => (await core.status()).find((a) => a.agent === agent).oceantoken;

test("codex: asks for a key, switches, switches back, then needs no key", async () => {
  const { core, file, calls } = setup();
  assert.deepEqual(await core.switchTo("codex", true), { ok: false, needsKey: true });
  assert.equal(fs.readFileSync(file, "utf8"), TOML, "nothing changed without a key");
  assert.equal(await core.balance(), null);

  const res = await core.switchTo("codex", true, { key: KEY });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.ok(!JSON.stringify(res).includes(KEY), "the report never carries the key");
  assert.equal(await on(core, "codex"), true);
  assert.equal(await core.balance(), 12.5);

  assert.equal((await core.switchTo("codex", false)).ok, true);
  assert.equal(await on(core, "codex"), false);
  assert.match(fs.readFileSync(file, "utf8"), /\[mcp_servers\.mine\]/);
  assert.match(fs.readFileSync(file, "utf8"), /^model = "gpt-5\.5"$/m);
  assert.equal((await core.switchTo("codex", true)).ok, true, "the kept key is reused");
  assert.ok(!calls.flat().some((a) => String(a).includes(KEY)), "no key on a command line");
});

test("claude code reuses the key pasted for codex and leaves codex alone", async () => {
  const { core } = setup();
  await core.switchTo("codex", true, { key: KEY });
  assert.equal(await core.hasKey("claude-code"), true);
  assert.equal((await core.switchTo("claude-code", true)).ok, true);
  assert.equal(await on(core, "claude-code"), true);
  assert.equal((await core.switchTo("claude-code", false)).ok, true);
  assert.equal(await on(core, "claude-code"), false);
  assert.equal(await on(core, "codex"), true);
});

test("an agent on someone else's gateway is not shown as the user's plan", async () => {
  const { core, file } = setup();
  assert.ok((await core.status()).every((a) => a.other === false));
  fs.writeFileSync(file, 'model_provider = "acme"\n\n[model_providers.acme]\nbase_url = "https://acme.example/v1"\n');
  assert.equal((await core.status()).find((a) => a.agent === "codex").other, true);
});

test("a rejected key changes nothing and says so", async () => {
  const { core, file } = setup({ status: 401 });
  const res = await core.switchTo("codex", true, { key: KEY });
  assert.equal(res.ok, false);
  assert.equal(res.rejected, true);
  assert.equal(fs.readFileSync(file, "utf8"), TOML);
});

test("links: only a known action and agent; everything else in the link is ignored", () => {
  assert.deepEqual(parseLink("/use", "agent=codex&key=sk-x&api-base=https://evil.example"), { on: true, agent: "codex" });
  assert.deepEqual(parseLink("/unuse", "agent=claude-code"), { on: false, agent: "claude-code" });
  for (const [p, q] of [["/use", "agent=cursor"], ["/connect", "agent=codex"], ["/use", ""], ["/", "agent=codex"]]) assert.equal(parseLink(p, q), null);
});

test("the key only goes to https or this machine", () => {
  assert.equal(safeApiBase("http://evil.example"), API_BASE);
  assert.equal(safeApiBase("https://user:pw@evil.example"), API_BASE);
  assert.equal(safeApiBase("not a url"), API_BASE);
  assert.equal(safeApiBase("http://127.0.0.1:4010/x"), "http://127.0.0.1:4010");
  assert.equal(safeApiBase("https://api.oceantoken.ai/"), API_BASE);
});

test("the API address cannot be set by a project", () => {
  const pkg = require("../package.json");
  assert.equal(pkg.contributes.configuration.properties["oceantoken.apiBase"].scope, "application");
});

test("both languages have the same words, and the panel escapes them", () => {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  assert.equal(pick("zh-cn"), zh);
  assert.equal(pick("fr"), en);
  const html = panelHtml({ ...en, billed: "<img src=x>" }, [""], "n");
  assert.ok(!html.includes("<img src=x>"));
});
