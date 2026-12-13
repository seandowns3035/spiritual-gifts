import { DATA } from "./data.js";

const { statements, gifts } = DATA;
const N = statements.length; // 57
const G = gifts.length; // 19
const PAGE_SIZE = 10;
const PAGES = Math.ceil(N / PAGE_SIZE);
const STORE = "radiant-spiritual-gifts-v1";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const kid of kids) if (kid != null) n.append(kid);
  return n;
};

// ---------- state ----------
let state = load() || { answers: Array(N).fill(null), page: 0, done: false };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && Array.isArray(s.answers) && s.answers.length === N) return s;
  } catch {}
  return null;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
}
const answeredCount = () => state.answers.filter((a) => a !== null).length;

// ---------- screens ----------
function show(id) {
  for (const s of ["intro", "quiz", "results"]) $(s).hidden = s !== id;
  window.scrollTo({ top: 0 });
}

function initIntro() {
  const n = answeredCount();
  if (state.done) {
    $("resume").hidden = false;
    $("resume").querySelector("p").innerHTML = "<b>Welcome back.</b> Your results are saved on this device.";
    $("resume-go").textContent = "See my results";
  } else if (n > 0) {
    $("resume").hidden = false;
    $("resume-count").textContent = n;
  }
  $("start").onclick = () => { state = { answers: Array(N).fill(null), page: 0, done: false }; save(); renderPage(); show("quiz"); };
  $("resume-go").onclick = () => { if (state.done) { renderResults(); show("results"); } else { renderPage(); show("quiz"); } };
  $("resume-reset").onclick = () => { localStorage.removeItem(STORE); state = { answers: Array(N).fill(null), page: 0, done: false }; $("resume").hidden = true; };
}

// ---------- questions ----------
const LABELS = ["Not true of me", "Rarely", "Sometimes", "Often", "Consistently"];
function renderPage() {
  const box = $("questions");
  box.replaceChildren();
  const start = state.page * PAGE_SIZE, end = Math.min(N, start + PAGE_SIZE);
  for (let i = start; i < end; i++) {
    const opts = el("div", { class: "opts" });
    for (let v = 0; v <= 4; v++) {
      const input = el("input", { type: "radio", name: `q${i}`, value: String(v), "aria-label": `${v}, ${LABELS[v]}` });
      if (state.answers[i] === v) input.checked = true;
      input.addEventListener("change", () => onAnswer(i, v));
      opts.append(el("label", { class: "opt" }, input, el("span", { class: v === 4 ? "four" : "", text: String(v) })));
    }
    const fs = el("fieldset", {}, el("legend", {}, el("span", { class: "n", text: String(i + 1) }), el("span", { text: statements[i] })), opts);
    box.append(el("div", { class: "q", id: `q-${i}` }, fs));
  }
  $("page-label").textContent = `Page ${state.page + 1} of ${PAGES}`;
  $("back").textContent = state.page === 0 ? "Back to intro" : "Back";
  $("next").textContent = state.page === PAGES - 1 ? "See my results" : "Next";
  $("left-hint").hidden = true;
  updateProgress();
}

function onAnswer(i, v) {
  state.answers[i] = v;
  save();
  updateProgress();
  document.getElementById(`q-${i}`).classList.remove("missing");
  if (!$("left-hint").hidden) {
    const left = [...document.querySelectorAll(".q.missing")].map((q) => Number(q.id.slice(2)) + 1);
    $("left-hint").hidden = left.length === 0;
    $("left-hint").textContent = left.length === 1 ? `Statement ${left[0]} still needs an answer.` : `${left.length} statements still need an answer: ${left.join(", ")}.`;
  }
  // move to the next unanswered statement on this page
  const start = state.page * PAGE_SIZE, end = Math.min(N, start + PAGE_SIZE);
  for (let j = i + 1; j < end; j++) {
    if (state.answers[j] === null) {
      const next = document.getElementById(`q-${j}`);
      const y = next.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: y, behavior: "smooth" });
      break;
    }
  }
}

function updateProgress() {
  const n = answeredCount();
  $("answered-label").textContent = `${n} of ${N}`;
  $("bar").style.width = `${(n / N) * 100}%`;
  document.querySelector(".progress").setAttribute("aria-valuenow", String(n));
}

$("next").onclick = () => {
  const start = state.page * PAGE_SIZE, end = Math.min(N, start + PAGE_SIZE);
  const missing = [];
  for (let i = start; i < end; i++) if (state.answers[i] === null) missing.push(i);
  if (missing.length) {
    missing.forEach((i) => document.getElementById(`q-${i}`).classList.add("missing"));
    const hint = $("left-hint");
    hint.hidden = false;
    hint.textContent = missing.length === 1
      ? `Statement ${missing[0] + 1} still needs an answer.`
      : `${missing.length} statements still need an answer: ${missing.map((i) => i + 1).join(", ")}.`;
    const first = document.getElementById(`q-${missing[0]}`);
    window.scrollTo({ top: first.getBoundingClientRect().top + window.scrollY - 140, behavior: "smooth" });
    return;
  }
  if (state.page < PAGES - 1) {
    state.page++;
    save();
    renderPage();
    window.scrollTo({ top: 0 });
  } else {
    state.done = true;
    save();
    renderResults();
    show("results");
  }
};
$("back").onclick = () => {
  if (state.page === 0) { show("intro"); return; }
  state.page--;
  save();
  renderPage();
  window.scrollTo({ top: 0 });
};

// ---------- scoring ----------
// Statement i belongs to gift i % 19. Each gift has three statements, so 0–12.
export function score(answers) {
  const totals = Array(G).fill(0), third = Array(G).fill(0);
  answers.forEach((a, i) => {
    const g = i % G;
    totals[g] += a ?? 0;
    if (i >= 2 * G) third[g] = a ?? 0;
  });
  // Rank by total, then by the "others have seen it" statement, then handout order.
  const ranked = gifts.map((gift, g) => ({ ...gift, index: g, total: totals[g], third: third[g] }))
    .sort((a, b) => b.total - a.total || b.third - a.third || a.index - b.index);
  return { totals, ranked };
}

// ---------- results ----------
function renderResults() {
  const { totals, ranked } = score(state.answers);
  const top = ranked.slice(0, 3);

  const topBox = $("top-gifts");
  topBox.replaceChildren();
  top.forEach((g, k) => {
    topBox.append(el("article", { class: "gift" },
      el("span", { class: "rank", text: `#${k + 1}` }),
      el("div", { class: "gift-head" },
        el("h3", { text: g.name }),
        el("div", { class: "score" }, String(g.total), el("small", { text: " / 12" }))),
      el("div", { class: "meta", text: `${g.family} · ${g.ref}` }),
      el("p", { text: g.desc }),
      el("div", { class: "practice" }, el("b", { text: "PRACTICE THIS WEEK" }), g.practice)));
  });

  const all = $("all-scores");
  all.replaceChildren();
  const topNames = new Set(top.map((g) => g.name));
  for (const fam of ["Manifestation Gifts", "Serving Gifts", "Equipping Gifts"]) {
    const block = el("div", { class: "family" }, el("div", { class: "family-name", text: fam }));
    gifts.forEach((g, i) => {
      if (g.family !== fam) return;
      const fill = el("div", { class: "fill" });
      fill.style.width = `${(totals[i] / 12) * 100}%`;
      block.append(el("div", { class: "srow" + (topNames.has(g.name) ? " top" : "") },
        el("span", { text: g.name }), el("div", { class: "track" }, fill), el("span", { class: "num", text: String(totals[i]) })));
    });
    all.append(block);
  }

  const sel = $("pursue");
  if (sel.options.length === 1) gifts.forEach((g) => sel.append(el("option", { value: g.name, text: g.name })));
  if (state.pursue) sel.value = state.pursue;
  if (state.saved) setStatus("ok", "Saved to your Radiant profile. You can save again if anything changes.");
  else setStatus("", "");
}

function setStatus(kind, msg) {
  const s = $("save-status");
  s.className = "status" + (kind ? " " + kind : "");
  s.textContent = msg;
}

const REASONS = {
  no_match: "We couldn’t find a Radiant profile with that email. Try the email you use for Church Center, or ask your group leader for help.",
  name_mismatch: "That email is on file, but under a different name. Check that your name matches your Church Center profile.",
  multiple_matches: "More than one profile matches that name and email. Please let your group leader know so our team can save it for you.",
};

$("save-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const firstName = f.firstName.value.trim(), lastName = f.lastName.value.trim(), email = f.email.value.trim();
  if (!firstName || !lastName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    setStatus("err", "Please enter your first name, last name, and a valid email.");
    return;
  }
  state.pursue = f.pursue.value;
  save();
  const { totals, ranked } = score(state.answers);
  const scores = Object.fromEntries(gifts.map((g, i) => [g.name, totals[i]]));
  const btn = $("save-btn");
  btn.disabled = true;
  setStatus("", "Saving…");
  try {
    const res = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName, email, topGifts: ranked.slice(0, 3).map((g) => g.name), pursue: state.pursue, scores }),
    });
    const json = await res.json().catch(() => ({}));
    if (json.saved) {
      state.saved = true;
      save();
      setStatus("ok", "Saved to your Radiant profile. Thank you!");
    } else {
      setStatus("err", REASONS[json.reason] || "Something went wrong while saving. Your results are still here, so try again in a minute.");
    }
  } catch {
    setStatus("err", "We couldn’t reach the server. Check your connection and try again. Your results are still here.");
  } finally {
    btn.disabled = false;
  }
});

$("print").onclick = () => window.print();
// Two taps instead of confirm(): dialogs don't work reliably inside app web views.
$("retake").onclick = (e) => {
  const b = e.currentTarget;
  if (!b.dataset.armed) {
    b.dataset.armed = "1";
    b.textContent = "Tap again to clear your answers";
    setTimeout(() => { delete b.dataset.armed; b.textContent = "Retake the assessment"; }, 4000);
    return;
  }
  delete b.dataset.armed;
  b.textContent = "Retake the assessment";
  state = { answers: Array(N).fill(null), page: 0, done: false };
  save();
  renderPage();
  show("quiz");
};

initIntro();
