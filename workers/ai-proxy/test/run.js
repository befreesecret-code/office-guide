/* 진짜 클로드를 부르지 않는 시험 (가짜 클라이언트·가짜 저장소). 돈이 들지 않는다. 실행: npm test */
import worker, { ask } from "../src/index.js";
import Anthropic from "@anthropic-ai/sdk";

let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra ?? ""); } };

function kv() { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } }; }
const ORIGIN = "https://befreesecret-code.github.io";
const env = (o = {}) => ({ ALLOWED_ORIGINS: ORIGIN, MODEL: "claude-opus-5-5", DAILY_LIMIT: "5", IP_LIMIT: "3", ANTHROPIC_API_KEY: "sk-test", COUNTS: kv(), ...o });
const req = (body, o = {}) => new Request("https://w.example/", { method: o.method || "POST", headers: { "Content-Type": "application/json", Origin: o.origin ?? ORIGIN, "CF-Connecting-IP": o.ip || "1.2.3.4" }, body: o.method === "OPTIONS" ? undefined : JSON.stringify(body) });

/* 가짜 클로드: 실제 SDK 를 쓰되 fetch 만 가짜로 바꿔 요청 모양을 그대로 검사한다 */
let lastBody = null, nextReply = null;
function fakeClient() {
  return new Anthropic({
    apiKey: "sk-test", maxRetries: 0,
    fetch: async (url, init) => {
      lastBody = JSON.parse(init.body);
      const r = typeof nextReply === "function" ? nextReply(lastBody) : nextReply;
      return new Response(JSON.stringify(r.body), { status: r.status || 200, headers: { "content-type": "application/json", "request-id": "req_test" } });
    },
  });
}
const msg = (content, stop = "end_turn") => ({ body: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 20 } } });

const deps = { client: fakeClient() };
const call = async (body, o, e) => { const ev = e || env(); const r = await worker.fetch(req(body, o), ev, null, deps); return { status: r.status, json: r.status === 204 ? null : await r.json(), headers: r.headers, env: ev }; };

// 1. 맞춤법 — 구조화된 답
nextReply = msg([{ type: "text", text: JSON.stringify({ corrected: "안 돼요.", changes: [{ before: "안되요", after: "안 돼요", reason: "‘되어요’의 준말은 ‘돼요’예요." }] }) }]);
let r = await call({ tool: "spell-check", text: "안되요." });
ok(r.status === 200 && r.json.result.corrected === "안 돼요." && r.json.result.changes.length === 1, "spell-check result", JSON.stringify(r.json));
ok(lastBody.model === "claude-opus-5-5" && lastBody.output_config.effort === "low" && lastBody.output_config.format && lastBody.output_config.format.type === "json_schema", "spell-check request shape", JSON.stringify(lastBody.output_config));
ok(!("thinking" in lastBody) && !("temperature" in lastBody), "no thinking/temperature params");
ok(lastBody.messages[0].content.includes("<글>\n안되요.\n</글>"), "user text wrapped");
ok(r.headers.get("Access-Control-Allow-Origin") === ORIGIN, "CORS header");

// 2. 요약 — 글자 답, 방식 반영
nextReply = msg([{ type: "text", text: "- 첫째\n- 둘째\n- 셋째" }]);
r = await call({ tool: "ai-summary", text: "긴 회의록", opts: { style: "action" } });
ok(r.status === 200 && r.json.result.startsWith("- 첫째"), "summary result");
ok(lastBody.messages[0].content.startsWith("이 글에서 '해야 할 일'"), "summary style used");
ok(!lastBody.output_config.format, "summary no schema");

// 3. 다듬기 — 모르는 방식이면 기본(정중하게)
nextReply = msg([{ type: "text", text: "확인 부탁드립니다." }]);
r = await call({ tool: "ai-rewrite", text: "확인 좀", opts: { style: "zzz" } });
ok(r.status === 200 && r.json.result === "확인 부탁드립니다." && lastBody.messages[0].content.startsWith("받는 사람이 상사나"), "rewrite default style");

// 4. 막는 경우들
r = await call({ tool: "spell-check", text: "x" }, { origin: "https://evil.example" });
ok(r.status === 403, "other origin blocked");
r = await call({ tool: "nope", text: "x" });
ok(r.status === 400 && /알 수 없는/.test(r.json.error), "unknown tool");
r = await call({ tool: "spell-check", text: "   " });
ok(r.status === 400, "empty text");
r = await call({ tool: "ai-rewrite", text: "가".repeat(2001) });
ok(r.status === 413 && /2,000자/.test(r.json.error), "too long", JSON.stringify(r.json));
r = await call({ tool: "spell-check", text: "x" }, {}, env({ ANTHROPIC_API_KEY: "" }));
ok(r.status === 503, "no key → not ready");
const pre = await worker.fetch(req(null, { method: "OPTIONS" }), env(), null, deps);
ok(pre.status === 204 && pre.headers.get("Access-Control-Allow-Methods").includes("POST"), "preflight");

// 5. 하루 한도 (한 사람 3번, 전체 5번)
const e = env();
nextReply = msg([{ type: "text", text: "ok" }]);
const codes = [];
for (let i = 0; i < 4; i++) codes.push((await call({ tool: "ai-rewrite", text: "a" }, { ip: "9.9.9.9" }, e)).status);
ok(codes.join() === "200,200,200,429", "per-ip limit", codes.join());
codes.length = 0;
for (let i = 0; i < 3; i++) codes.push((await call({ tool: "ai-rewrite", text: "a" }, { ip: "8.8.8." + i }, e)).status);
ok(codes.join() === "200,200,429", "global limit", codes.join());
ok(![...e.COUNTS.m.keys()].some((k) => k.includes("9.9.9.9")), "ip not stored raw", [...e.COUNTS.m.keys()].join());

// 6. 실패해도 횟수를 세지 않음 + 거절·잘림 처리
const e2 = env();
nextReply = { status: 529, body: { type: "error", error: { type: "overloaded_error", message: "Overloaded" } } };
r = await call({ tool: "ai-summary", text: "a" }, {}, e2);
ok(r.status === 503 && /바빠요/.test(r.json.error) && e2.COUNTS.m.size === 0, "overloaded → no count", JSON.stringify(r.json));
nextReply = msg([], "refusal");
r = await call({ tool: "ai-summary", text: "a" });
ok(r.status === 422 && /다룰 수 없어요/.test(r.json.error), "refusal message");
nextReply = msg([{ type: "text", text: "{\"corrected\": \"abc" }], "max_tokens");
r = await call({ tool: "spell-check", text: "a" });
ok(r.status === 422 && /너무 길어져서/.test(r.json.error), "spell max_tokens", JSON.stringify(r.json));
nextReply = msg([{ type: "text", text: "앞부분" }], "max_tokens");
r = await call({ tool: "ai-rewrite", text: "a" });
ok(r.status === 200 && r.json.cut === true, "rewrite cut flag");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
