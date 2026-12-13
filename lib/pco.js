import { PCO_BASE } from "./config.js";

function authHeader() {
  const id = process.env.PCO_APP_ID;
  const secret = process.env.PCO_SECRET;
  if (!id || !secret) throw new Error("Missing PCO_APP_ID or PCO_SECRET environment variables");
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

export async function pco(path, { method = "GET", body } = {}) {
  const res = await fetch(path.startsWith("http") ? path : PCO_BASE + path, {
    method,
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const detail = json?.errors?.map((e) => e.detail || e.title).join("; ") || text;
    const err = new Error(`Planning Center ${method} ${path} failed (${res.status}): ${detail}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

const norm = (s) => (s || "").trim().toLowerCase();

// Find active or inactive people whose email matches exactly, then keep only
// those whose last name matches and whose first name, given name or nickname matches.
export async function findPerson({ firstName, lastName, email }) {
  const q = new URLSearchParams({ include: "emails", "where[emails][address]": email.trim(), per_page: "25" });
  const json = await pco(`/people?${q}`);
  const people = json?.data || [];
  const matches = people.filter((p) => {
    const a = p.attributes || {};
    const firsts = [a.first_name, a.given_name, a.nickname].map(norm).filter(Boolean);
    return norm(a.last_name) === norm(lastName) && firsts.includes(norm(firstName));
  });
  return { emailMatches: people.length, matches };
}

// Replace this person's answers for the given field definitions.
// answers: [{ fieldId, values: [string, ...] }]  (checkboxes = several values)
export async function replaceFieldData(personId, answers) {
  const fieldIds = new Set(answers.map((a) => a.fieldId));
  const existing = await pco(`/people/${personId}/field_data?include=field_definition&per_page=100`);
  const toDelete = (existing?.data || []).filter((d) =>
    fieldIds.has(d.relationships?.field_definition?.data?.id)
  );
  for (const d of toDelete) await pco(`/field_data/${d.id}`, { method: "DELETE" });

  const created = [];
  for (const a of answers) {
    for (const value of a.values) {
      const json = await pco(`/people/${personId}/field_data`, {
        method: "POST",
        body: { data: { type: "FieldDatum", attributes: { field_definition_id: a.fieldId, value } } },
      });
      created.push({ fieldId: a.fieldId, value, id: json?.data?.id, stored: json?.data?.attributes?.value });
    }
  }
  return { deleted: toDelete.length, created };
}
