const crypto = require("node:crypto");
const vscode = require("vscode");
const { AGENTS, API_BASE, createCore, parseLink } = require("./core.cjs");
const { panelHtml } = require("./panel.cjs");
const { pick } = require("./text.cjs");

const CONSOLE = "https://app.oceantoken.ai/ui/";
const LINKS = {
  keys: `${CONSOLE}?page=api-keys&src=cli&tool=editor`,
  topUp: `${CONSOLE}?page=billing&src=cli&tool=editor`,
};
// Shown as starting models for Codex; "" keeps the automatic choice.
const MODELS = ["", "openai/gpt-6.3-astra", "openai/gpt-5.5", "deepseek/deepseek-v4-pro"];

function activate(context) {
  const t = pick(vscode.env.language);
  const core = createCore({ apiBase: () => vscode.workspace.getConfiguration("oceantoken").inspect("apiBase")?.globalValue || API_BASE });
  let view = null;
  let state = { agents: [], balance: null, hasKey: false, busy: null, reload: false, error: null };

  const bar = vscode.window.createStatusBarItem("oceantoken.status", vscode.StatusBarAlignment.Right, 90);
  bar.name = "OceanToken";
  bar.command = "oceantoken.menu";
  bar.show();

  const provider = (agent, on) => (on ? "OceanToken" : t.plan[agent]);
  function render(patch = {}) {
    state = { ...state, ...patch };
    const on = state.agents.filter((a) => a.oceantoken).map((a) => t.name[a.agent]);
    bar.text = `$(${state.busy ? "sync~spin" : "arrow-swap"}) OceanToken: ${on.length ? on.join(" + ") : t.off}`;
    bar.tooltip = state.balance === null ? t.menu : `${t.menu}\n${t.balance}: $${state.balance.toFixed(2)}`;
    view?.webview.postMessage(state);
  }
  async function refresh() {
    render({ agents: await core.status(), hasKey: await core.hasKey("codex") });
    render({ balance: await core.balance() });
  }

  async function askKey() {
    const choice = await vscode.window.showQuickPick(
      [
        { label: `$(key) ${t.keyPaste}`, id: "paste" },
        { label: `$(link-external) ${t.keyCreate}`, description: t.keyNone, id: "create" },
      ],
      { title: "OceanToken", ignoreFocusOut: true },
    );
    if (!choice) return null;
    if (choice.id === "create") await vscode.env.openExternal(vscode.Uri.parse(LINKS.keys));
    const key = await vscode.window.showInputBox({
      title: t.keyTitle,
      prompt: t.keyHint,
      password: true,
      ignoreFocusOut: true,
      validateInput: (v) => (/^\s*sk-[A-Za-z0-9_-]{8,}\s*$/.test(v) ? null : t.keyBad),
    });
    return key?.trim() || null;
  }

  async function change(agent, on, model) {
    if (state.busy || !AGENTS.includes(agent)) return;
    let key;
    if (on && !(await core.hasKey(agent))) {
      key = await askKey();
      if (!key) return;
    }
    render({ busy: agent, error: null });
    let res;
    try {
      res = await core.switchTo(agent, on, { key, model: MODELS.includes(model) ? model : "" });
    } catch (err) {
      res = { ok: false, error: err.message };
    }
    if (!res.ok) {
      const error = res.rejected ? t.rejected : `${t.failed}: ${res.error ?? ""}`;
      render({ busy: null, error });
      vscode.window.showErrorMessage(error);
      return refresh();
    }
    render({ busy: null, reload: true });
    await refresh();
    const pressed = await vscode.window.showInformationMessage(t.done(t.name[agent], provider(agent, on)), t.reload, t.later);
    if (pressed === t.reload) vscode.commands.executeCommand("workbench.action.reloadWindow");
  }

  async function menu() {
    await refresh();
    const items = state.agents.map((a) => ({
      label: `${t.name[a.agent]}: ${a.oceantoken ? t.back(t.plan[a.agent]) : t.toOT}`,
      description: `${t.onNow} ${a.other ? t.other : provider(a.agent, a.oceantoken)}`,
      run: () => change(a.agent, !a.oceantoken),
    }));
    items.push({ label: t.openPanel, run: () => vscode.commands.executeCommand("oceantoken.panel.focus") });
    const picked = await vscode.window.showQuickPick(items, { title: "OceanToken", placeHolder: t.menu });
    await picked?.run();
  }

  context.subscriptions.push(
    bar,
    vscode.commands.registerCommand("oceantoken.menu", menu),
    vscode.commands.registerCommand("oceantoken.refresh", refresh),
    vscode.commands.registerCommand("oceantoken.open", () => vscode.commands.executeCommand("oceantoken.panel.focus")),
    vscode.window.registerWebviewViewProvider("oceantoken.panel", {
      resolveWebviewView(v) {
        view = v;
        v.webview.options = { enableScripts: true, localResourceRoots: [] };
        v.webview.html = panelHtml(t, MODELS, crypto.randomBytes(16).toString("base64"));
        v.webview.onDidReceiveMessage((m) => {
          if (m?.type === "ready") refresh();
          else if (m?.type === "switch") change(m.agent, m.on === true, m.model);
          else if (m?.type === "refresh") refresh();
          else if (m?.type === "reload") vscode.commands.executeCommand("workbench.action.reloadWindow");
          else if (m?.type === "link" && Object.hasOwn(LINKS, m.to)) vscode.env.openExternal(vscode.Uri.parse(LINKS[m.to]));
        });
        v.onDidChangeVisibility(() => v.visible && refresh());
        v.onDidDispose(() => (view = null));
      },
    }),
    vscode.window.registerUriHandler({
      async handleUri(uri) {
        const link = parseLink(uri.path, uri.query);
        if (!link) return vscode.window.showWarningMessage(t.linkBad);
        await vscode.commands.executeCommand("oceantoken.panel.focus");
        const ok = await vscode.window.showInformationMessage(
          t.linkAsk(t.name[link.agent], provider(link.agent, link.on)),
          { modal: true, detail: t.linkInfo },
          t.confirm,
        );
        if (ok === t.confirm) await change(link.agent, link.on);
      },
    }),
  );
  render();
  refresh().catch(() => {});
}

module.exports = { activate, deactivate() {} };
