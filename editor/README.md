# OceanToken Switch

Switch Codex and Claude Code between your own plan and OceanToken from VS Code or Cursor, and switch back any time.

- **Panel and status bar.** See what each agent runs on and your OceanToken balance.
- **One key.** Paste an OceanToken API key the first time. Later switches, for either agent, reuse it.
- **Your settings stay yours.** Your own model line, tools and chats are kept when you switch back.

Reload the window after a switch so new sessions use it.

## What it changes

It runs the same code as [`@oceantoken/cli`](../cli/README.md): Codex's `config.toml` and Claude Code's `settings.json`, on this computer. The key is stored in those files and in `~/.oceantoken/cli-state.json`, readable only by you, and is sent only to the OceanToken API.

## Links

`vscode://oceantoken.oceantoken-switch/use?agent=codex` (or `unuse`, or `agent=claude-code`) opens the panel and asks before switching. A link can only name the agent; a key, model or address in it is ignored.

## Try it from this repository

```bash
code --extensionDevelopmentPath="$PWD/editor"
```

Not published yet.
