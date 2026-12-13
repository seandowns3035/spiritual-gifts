// Runs api/submit.js against a fake Planning Center. No network.
import assert from "node:assert/strict";
import handler from "../api/submit.js";

process.env.PCO_APP_ID = "test";
process.env.PCO_SECRET = "test";

const calls = [];
let people = [];
let existing = [];
globalThis.fetch = async (url, opts = {}) => {
  const method = opts.method || "GET";
  calls.push({ method, url, body: opts.body ? JSON.parse(opts.body) : undefined });
  const ok = (json, status = 200) => ({ ok: true, status, text: async () => JSON.stringify(json) });
  if (method === "GET" && url.includes("/people?")) return ok({ data: people });
  if (method === "GET" && url.includes("/field_data")) return ok({ data: existing });
  if (method === "DELETE") return { ok: true, status: 204, text: async () => "" };
  if (method === "POST") {
    const b = JSON.parse(opts.body);
    return ok({ data: { id: String(calls.length), attributes: { value: b.data.attributes.value } } }, 201);
  }
  throw new Error("unexpected " + method + " " + url);
};

function run(body, query = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(j) { resolve({ status: this.statusCode, body: j }); },
    };
    handler({ method: "POST", body, query }, res);
  });
}

const sean = { id: "191934548", attributes: { first_name: "Sean", last_name: "Downs", given_name: null, nickname: null } };
const base = { firstName: "Sean", lastName: "Downs", email: "sdowns@radiantchurch.tv", topGifts: ["Teaching", "Leadership"], pursue: "Prophecy", scores: { Teaching: 11, Leadership: 10, Mercy: 4 }, date: "2026-12-13" };

// 1. bad input
let r = await run({ ...base, topGifts: ["Juggling"] });
assert.equal(r.status, 400);

// 2. no match
people = []; calls.length = 0;
r = await run(base);
assert.equal(r.body.reason, "no_match");
assert.ok(!calls.some((c) => c.method !== "GET"), "no writes on no match");

// 3. name mismatch
people = [{ id: "1", attributes: { first_name: "Someone", last_name: "Else" } }];
r = await run(base);
assert.equal(r.body.reason, "name_mismatch");

// 4. dry run
people = [sean]; calls.length = 0;
r = await run(base, { dryRun: "1" });
assert.deepEqual([r.body.ok, r.body.personId], [true, "191934548"]);
assert.ok(!calls.some((c) => c.method !== "GET"), "no writes on dry run");

// 5. real save replaces old answers in our fields only
existing = [
  { id: "a", relationships: { field_definition: { data: { id: "1158742" } } } }, // old top gift
  { id: "b", relationships: { field_definition: { data: { id: "662191" } } } }, // unrelated field
];
calls.length = 0;
r = await run(base);
assert.equal(r.body.saved, true);
assert.equal(r.body.deleted, 1);
const deletes = calls.filter((c) => c.method === "DELETE").map((c) => c.url);
assert.deepEqual(deletes, ["https://api.planningcenteronline.com/people/v2/field_data/a"]);
const posts = calls.filter((c) => c.method === "POST").map((c) => c.body.data.attributes);
assert.deepEqual(posts, [
  { field_definition_id: "1158742", value: "Teaching" },
  { field_definition_id: "1158742", value: "Leadership" },
  { field_definition_id: "1158745", value: "2026-12-13" },
  { field_definition_id: "1158744", value: "Prophecy" },
  { field_definition_id: "1158746", value: "Teaching 11, Leadership 10, Mercy 4" },
]);
const lookup = calls.find((c) => c.url.includes("/people?")).url;
assert.ok(lookup.includes("where%5Bemails%5D%5Baddress%5D=sdowns%40radiantchurch.tv"), lookup);

console.log("all tests passed");
