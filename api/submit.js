import { GIFTS, FIELDS } from "../lib/config.js";
import { findPerson, replaceFieldData } from "../lib/pco.js";

// POST /api/submit
// Body: { firstName, lastName, email, topGifts: [3 gift names], pursue: gift name,
//         scores: { "Gift name": 0-12, ... }, date?: "YYYY-MM-DD" }
// Add ?dryRun=1 to look up the person without writing anything.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Use POST" });

  const b = typeof req.body === "string" ? safeParse(req.body) : req.body || {};
  const firstName = String(b.firstName || "").trim();
  const lastName = String(b.lastName || "").trim();
  const email = String(b.email || "").trim();
  const topGifts = Array.isArray(b.topGifts) ? b.topGifts : [];
  const pursue = b.pursue ? String(b.pursue) : "";
  const scores = b.scores && typeof b.scores === "object" ? b.scores : {};
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : todayInDetroit();

  const problems = [];
  if (!firstName || !lastName) problems.push("First and last name are required.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) problems.push("A valid email is required.");
  if (topGifts.length < 1 || topGifts.length > 3) problems.push("Choose one to three top gifts.");
  if (topGifts.some((g) => !GIFTS.includes(g))) problems.push("Unknown gift in top gifts.");
  if (pursue && !GIFTS.includes(pursue)) problems.push("Unknown gift to pursue.");
  for (const [g, v] of Object.entries(scores)) {
    if (!GIFTS.includes(g) || !Number.isInteger(v) || v < 0 || v > 12) {
      problems.push(`Bad score for ${g}.`);
      break;
    }
  }
  if (problems.length) return res.status(400).json({ ok: false, error: problems.join(" ") });

  try {
    const { emailMatches, matches } = await findPerson({ firstName, lastName, email });
    if (matches.length !== 1) {
      return res.status(200).json({
        ok: false,
        saved: false,
        reason: matches.length === 0 ? (emailMatches ? "name_mismatch" : "no_match") : "multiple_matches",
      });
    }
    const person = matches[0];
    if (req.query?.dryRun) return res.status(200).json({ ok: true, dryRun: true, personId: person.id });

    const scoreText = GIFTS.filter((g) => g in scores)
      .sort((a, b) => scores[b] - scores[a])
      .map((g) => `${g} ${scores[g]}`)
      .join(", ");

    const answers = [
      { fieldId: FIELDS.topGifts, values: topGifts },
      { fieldId: FIELDS.date, values: [date] },
    ];
    if (pursue) answers.push({ fieldId: FIELDS.pursue, values: [pursue] });
    if (scoreText) answers.push({ fieldId: FIELDS.scores, values: [scoreText] });

    const result = await replaceFieldData(person.id, answers);
    return res.status(200).json({ ok: true, saved: true, personId: person.id, ...result });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ ok: false, saved: false, error: e.message });
  }
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return {}; }
}

function todayInDetroit() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Detroit" }).format(new Date());
}
