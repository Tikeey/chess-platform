import assert from "node:assert/strict";
import test from "node:test";
import { recoverMove } from "../src/api/recoverMove.js";
import { timedApi } from "../src/api/client.js";

test("a stalled move times out once and recovery only reads server state", async (t) => {
  const calls = [];
  globalThis.document = { cookie: "csrftoken=test" };
  t.after(() => { delete globalThis.document; });
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", (ms) => {
    assert.equal(ms, 10_000);
    return timeout(10);
  });
  t.mock.method(globalThis, "fetch", async (url, { method, signal }) => {
    calls.push(method);
    if (method === "POST") {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 1000);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(signal.reason);
        });
      });
    }
    return Response.json(url.endsWith("/me/") ? { user } : { attempt: { id: 4, fen: "reply" } });
  });
  await assert.rejects(timedApi("/attempts/4/moves/", { method: "POST" }), { name: "TimeoutError" });
  const restored = await recoverMove(timedApi, 9, 4);
  assert.equal(restored.fen, "reply");
  assert.deepEqual(calls, ["POST", "GET", "GET"]);
});

const user = { rating: 1484, level: null, onboarding: "calibrating" };

function server(task) {
  return async (path, options) => {
    assert.equal(options, undefined, "recovery must never POST a move");
    if (path === "/auth/me/") return { user };
    assert.equal(path, "/puzzles/9/");
    return { position_fen: "initial", ...task };
  };
}

test("a committed move restores the opponent reply", async () => {
  const attempt = { id: 4, fen: "reply", ply: 2 };
  const state = await recoverMove(server({ attempt }), 9, 4);
  assert.equal(state.fen, "reply");
  assert.equal(state.attempt, attempt);
});

test("a lost final response restores the result and rating", async () => {
  const last_finished = { id: 4, status: "failed", fen: "previous" };
  const state = await recoverMove(server({ last_finished }), 9, 4);
  assert.equal(state.attempt, last_finished);
  assert.deepEqual(state.progress, user);
});

test("a failed start cannot revive an old result", async () => {
  const state = await recoverMove(server({ last_finished: { id: 3 } }), 9, null);
  assert.equal(state.attempt, null);
  assert.equal(state.fen, "initial");
});

test("an offline board has no speculative fallback", async () => {
  await assert.rejects(recoverMove(async () => { throw new Error("offline"); }, 9, 4), /offline/);
});
