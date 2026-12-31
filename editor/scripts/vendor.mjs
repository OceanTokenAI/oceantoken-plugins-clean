// Copy the CLI into the extension before packaging, so both switch with exactly the same code.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
execFileSync(process.execPath, [at("../../cli/scripts/sync-skills.mjs")], { stdio: "inherit" });
fs.rmSync(at("../vendor"), { recursive: true, force: true });
for (const item of ["src", "skills", "package.json", "LICENSE"]) {
  fs.cpSync(at(`../../cli/${item}`), at(`../vendor/cli/${item}`), { recursive: true });
}
console.log("vendored cli/ into editor/vendor/cli");
