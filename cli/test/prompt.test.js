import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { promptHidden, promptYesNo } from "../src/lib/prompt.js";

const ask = async (prompt, keys) => {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (d) => (shown += d));
  const answer = prompt("Q: ", { input, output });
  input.write(keys);
  return { answer: await answer, shown };
};

test("the key prompt returns the pasted key and never shows it", async () => {
  const { answer, shown } = await ask(promptHidden, "sk-secret\r");
  assert.equal(answer, "sk-secret");
  assert.doesNotMatch(shown, /secret/);
});

test("Ctrl+C or Ctrl+D at a prompt is an empty answer, not a crash", async () => {
  for (const key of ["\x03", "\x04"]) {
    assert.equal((await ask(promptHidden, key)).answer, "");
    assert.equal((await ask(promptYesNo, key)).answer, false);
  }
  assert.equal((await ask(promptYesNo, "y\r")).answer, true);
});
