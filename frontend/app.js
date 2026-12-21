// VeilLedger demo — Tim Remote Jakarta x Klien Singapura.
// REAL: SHA-256 commitment + claim hashes (WebCrypto), perspective logic.
// SIMULATED (labelled in-page): FHE ciphertext handles and decryption.
//   Production: ConfidentialPayroll.sol (Zama Protocol, BSC testnet 97) +
//   VeilLedgerRegistry.sol (BSC testnet). See README "What's real vs simulated".
"use strict";

const PEOPLE = [
  { name: "Alya Rahman",   role: "Smart-contract engineer" },
  { name: "Bima Prasetyo", role: "Frontend engineer" },
  { name: "Sari Wulandari", role: "Product designer" },
  { name: "Dewi Lestari",  role: "Backend engineer" },
  { name: "Eko Saputra",   role: "DevOps / SRE" },
];

let state = null;
let view = "public";
let meIndex = 0;

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");

function randHandle() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return "0x" + [...b].map((x) => x.toString(16).padStart(2, "0")).join("") + "…";
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function newBatch() {
  const now = new Date();
  const label = "VL-" + now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0")
    + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  const employees = PEOPLE.map((p) => {
    const salary = 1800 + Math.floor(Math.random() * 54) * 100; // fictional USDT/month
    return {
      ...p, salary,
      thr: Math.round(salary * (0.5 + Math.random() * 0.5) / 50) * 50, // THR/bonus
      handle: randHandle(), claimed: false, claimHash: null,
    };
  });
  state = { label, employees, totalHandle: randHandle(),
            auditorGranted: false, incomeProofShared: false, commitment: null };
  const canonical = JSON.stringify({
    batch: label, scenario: "jakarta-remote-team x singapore-client",
    employees: employees.map((e) => [e.name, e.role, e.salary, e.thr]),
  });
  state.commitment = await sha256Hex(canonical);
  for (const e of employees) {
    e.claimHash = await sha256Hex(label + ":" + e.name + ":" + e.salary + ":" + e.thr);
  }
  $("batchLabel").textContent = label;
  render();
  runFheViz();
}

function canSee(i) {
  if (view === "employer") return true;
  if (view === "employee") return i === meIndex;
  if (view === "bank") {
    if (state.auditorGranted) return true;               // company auditor: this batch
    return state.incomeProofShared && i === meIndex;     // bank/KPR/tax: one person only
  }
  return false; // public + coworker: nobody's salary, not even "just to compare"
}
function canSeeTotal() {
  return view === "employer" || (view === "bank" && state.auditorGranted);
}

const NOTES = {
  public: "🌐 <strong>Publik:</strong> you see the batch exists, covers 5 people, and its commitment. Every salary + THR is an FHE ciphertext — nothing to read, rank, or use to target someone with a scam.",
  coworker: "👀 <strong>Rekan Kerja:</strong> you work on the same team, paid by the same Singapore client — and you still cannot peek at a colleague's salary or THR. No comparison, no social tax, no awkwardness. Your own pay is in the Employee view.",
  employer: "🏢 <strong>Employer (klien Singapura):</strong> you created this batch, so the ACL lets you decrypt every balance and the total. Nobody outside this view can.",
  employee: "👤 <strong>Employee:</strong> you decrypt <em>only your own</em> salary + THR. Colleagues' pay stays ciphertext — even inside the same batch. Claim when ready; the registry records a hash, not your name or amount.",
  bank: "🏦 <strong>Bank / Auditor:</strong> selective disclosure. An employee can share proof of <em>their own</em> income in one click (mortgage/KPR, tax/NPWP) — the bank sees one salary, not the team, not the history. Separately, the employer can grant a company auditor this one batch only.",
};

function render() {
  $("viewNote").innerHTML = NOTES[view];
  $("employeePicker").hidden = !(view === "employee" || view === "bank");
  $("auditorBar").hidden = view !== "bank";
  $("auditorStatus").innerHTML =
    (state.incomeProofShared ? "✅ Proof of income shared for <strong>" + state.employees[meIndex].name + "</strong> only. " : "No income proof shared yet. ")
    + (state.auditorGranted ? "✅ Auditor granted <strong>this batch only</strong>." : "Auditor has no batch grant.");
  $("proofBtn").disabled = state.incomeProofShared;
  $("grantBtn").disabled = state.auditorGranted;

  const sel = $("employeeSelect");
  if (!sel.options.length) {
    state.employees.forEach((e, i) => sel.add(new Option(e.name + " — " + e.role, i)));
    sel.addEventListener("change", () => { meIndex = Number(sel.value); render(); });
  }

  $("payrollBody").innerHTML = state.employees.map((e, i) => {
    const see = canSee(i);
    const amt = (v) => see ? fmt(v) + " USDT" : '<span class="hidden-amt">••••••</span>';
    const claim = e.claimed
      ? '<span class="claimed">✓ claimed</span>'
      : (view === "employee" && i === meIndex
          ? '<button class="btn btn-small claim-btn" data-claim="' + i + '">Claim salary + THR</button>'
          : '<span class="dim">pending</span>');
    return "<tr" + ((view === "employee" || view === "bank") && i === meIndex ? ' class="is-me"' : "") + ">"
      + "<td><strong>" + e.name + "</strong></td><td class='dim'>" + e.role + "</td>"
      + "<td class='salary'>" + amt(e.salary) + "</td><td class='salary'>" + amt(e.thr) + "</td>"
      + "<td class='mono handle'>" + e.handle + "</td><td>" + claim + "</td></tr>";
  }).join("");

  document.querySelectorAll("[data-claim]").forEach((btn) =>
    btn.addEventListener("click", () => claimSalary(Number(btn.dataset.claim))));

  const total = state.employees.reduce((s, e) => s + e.salary + e.thr, 0);
  $("totalCell").innerHTML = canSeeTotal() ? fmt(total) + " USDT" : '<span class="hidden-amt">••••••</span>';
  $("totalHandle").textContent = state.totalHandle;
  $("commitmentHash").textContent = "0x" + state.commitment;
  $("commitMeta").textContent = "batchId=" + state.label + " · employees=" + state.employees.length
    + " · ConfidentialPayroll euint64 (Zama, BSC testnet 97) · VeilLedgerRegistry commitment (BSC testnet)";
}

function claimSalary(i) {
  state.employees[i].claimed = true;
  render();
  $("viewNote").innerHTML = "✅ <strong>Claim settled.</strong> Registry recorded claim hash <code class='mono'>0x"
    + state.employees[i].claimHash.slice(0, 16) + "…</code> — a second claim with the same hash would revert "
    + "(<code>ClaimAlreadyMarked</code>). The public learns a claim happened, not who or how much.";
}

function runFheViz() {
  const steps = [
    ["1 · Encrypt client-side", "relayer SDK: salary + THR → ciphertext + input proof"],
    ["2 · FHE.fromExternal()", "contract verifies proof, stores euint64 handle"],
    ["3 · FHE.add() × 5", "balances + total accumulate on ciphertexts"],
    ["4 · FHE.allow() ACL", "employee / employer / bank / auditor — per grant"],
    ["5 · Anchor on BSC", "commitmentRoot + claim hashes, zero amounts"],
  ];
  $("fheFlow").innerHTML = steps.map(([t, s], i) =>
    (i ? '<span class="fhe-plus">→</span>' : "")
    + '<div class="fhe-step"><strong>' + t + "</strong><span>" + s + "</span></div>").join("");
  document.querySelectorAll(".fhe-step").forEach((el, i) =>
    setTimeout(() => el.classList.add("on"), 250 + i * 420));
}

document.querySelectorAll(".view-tab").forEach((tab) =>
  tab.addEventListener("click", () => {
    document.querySelectorAll(".view-tab").forEach((t) => t.classList.remove("is-active"));
    tab.classList.add("is-active");
    view = tab.dataset.view;
    render();
  }));

$("proofBtn").addEventListener("click", () => { state.incomeProofShared = true; render(); });
$("grantBtn").addEventListener("click", () => { state.auditorGranted = true; render(); });
$("newBatchBtn").addEventListener("click", newBatch);

newBatch();
