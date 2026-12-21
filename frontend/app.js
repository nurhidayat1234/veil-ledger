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

// ---- Connect Wallet (REAL, EIP-1193, read-only) ----
// Connects window.ethereum, enforces BSC Testnet (chain 97), shows the
// account's real tBNB balance and reads owner() live from the deployed
// VeilLedgerRegistry via eth_call. No transaction is sent, no signature
// is requested. The FHE parts above remain labelled simulations.
const BSC_TESTNET = {
  chainId: "0x61", // 97
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "Testnet BNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://data-seed-prebsc-1-s1.binance.org:8545"],
  blockExplorerUrls: ["https://testnet.bscscan.com"],
};
const REGISTRY = "0x2151aa33a663315b08A1Ca9f4e1d5b276dcf11AC";
const PAYROLL = "0x1963A14Bf10d9A869c9622d3944adf3F06f8752A";
const EXPLORER = "https://testnet.bscscan.com/address/";
let walletAccount = null;

const shortAddr = (a) => a.slice(0, 6) + "…" + a.slice(-4);

function walletPanel(html, warn) {
  const p = $("walletPanel");
  p.innerHTML = html;
  p.hidden = false;
  p.classList.toggle("is-warn", !!warn);
}

function setWalletUI() {
  const btn = $("connectBtn");
  if (walletAccount) {
    btn.textContent = "🟢 " + shortAddr(walletAccount);
    btn.classList.add("is-connected");
    btn.title = walletAccount;
    $("disconnectBtn").hidden = false;
  } else {
    btn.textContent = "🔗 Connect Wallet";
    btn.classList.remove("is-connected");
    btn.title = "";
    $("disconnectBtn").hidden = true;
  }
}

async function ensureBscTestnet(eth) {
  const chainId = await eth.request({ method: "eth_chainId" });
  if (chainId === BSC_TESTNET.chainId) return true;
  try {
    await eth.request({ method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_TESTNET.chainId }] });
    return true;
  } catch (e) {
    if (e && e.code === 4902) { // chain not added yet
      await eth.request({ method: "wallet_addEthereumChain", params: [BSC_TESTNET] });
      return true;
    }
    throw e;
  }
}

async function refreshWalletInfo() {
  if (!walletAccount || !window.ethereum) return;
  const eth = window.ethereum;
  try {
    const chainId = await eth.request({ method: "eth_chainId" });
    const onBsc = chainId === BSC_TESTNET.chainId;
    let balanceLine = "";
    let ownerLine = "";
    if (onBsc) {
      const balHex = await eth.request({ method: "eth_getBalance",
        params: [walletAccount, "latest"] });
      const tbnb = Number(BigInt(balHex)) / 1e18;
      balanceLine = "<p>💰 Balance: <strong>" + tbnb.toFixed(6) + " tBNB</strong> (BSC testnet)</p>";
      try { // owner() selector 0x8da5cb5b — live read from deployed Registry
        const res = await eth.request({ method: "eth_call",
          params: [{ to: REGISTRY, data: "0x8da5cb5b" }, "latest"] });
        const owner = "0x" + res.slice(-40);
        ownerLine = "<p>📖 Live on-chain read — Registry <code>owner()</code> = <span class='mono'>"
          + shortAddr(owner) + "</span> ✓ contract is live</p>";
      } catch (_) { ownerLine = ""; }
    }
    walletPanel(
      "<h3><span class='net-dot" + (onBsc ? "" : " bad") + "'></span>"
      + (onBsc ? "Connected to BNB Smart Chain Testnet (chain 97)"
               : "Connected, but on the wrong network (chain " + parseInt(chainId, 16) + ") — please switch to BSC Testnet (97)")
      + "</h3>"
      + "<p>👛 Account: <span class='mono'>" + walletAccount + "</span></p>"
      + balanceLine + ownerLine
      + "<p>Deployed contracts: <a href='" + EXPLORER + REGISTRY + "' target='_blank' rel='noopener'>VeilLedgerRegistry " + shortAddr(REGISTRY) + "</a>"
      + " · <a href='" + EXPLORER + PAYROLL + "' target='_blank' rel='noopener'>ConfidentialPayroll " + shortAddr(PAYROLL) + "</a> (testnet.bscscan.com)</p>"
      + "<p class='muted small'>Read-only connection: no transaction sent, no signature requested. "
      + "FHE encryption/decryption in the demo above is still a labelled simulation until the Zama relayer is wired.</p>",
      !onBsc);
  } catch (_) {
    walletPanel("<h3>Wallet connected</h3><p>👛 Account: <span class='mono'>" + walletAccount
      + "</span></p><p>Could not read network details right now — please check your wallet.</p>", true);
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    walletPanel("<h3>No wallet found</h3><p>This demo connects to a browser wallet on BSC testnet. "
      + "Please install <a href='https://metamask.io/download/' target='_blank' rel='noopener'>MetaMask</a> "
      + "(official site), then reload this page and click Connect Wallet again.</p>", true);
    return;
  }
  const eth = window.ethereum;
  try {
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    if (!accounts || !accounts.length) {
      walletPanel("<h3>No account shared</h3><p>Your wallet did not share an account. "
        + "Click Connect Wallet and approve the connection to continue.</p>", true);
      return;
    }
    walletAccount = accounts[0];
    setWalletUI();
    try {
      await ensureBscTestnet(eth);
    } catch (e) {
      walletPanel("<h3>Network switch declined</h3><p>VeilLedger runs on BNB Smart Chain Testnet (chain 97). "
        + "Please approve the network switch in your wallet, or add BSC Testnet manually, then reconnect.</p>", true);
      return;
    }
    await refreshWalletInfo();
  } catch (e) {
    walletPanel("<h3>Connection declined</h3><p>No problem — nothing was connected and nothing was signed. "
      + "Click Connect Wallet whenever you are ready.</p>", true);
  }
}

function disconnectWallet() { // local only; wallet-side permission stays with the user
  walletAccount = null;
  setWalletUI();
  walletPanel("<h3>Disconnected</h3><p>This page no longer shows your account. "
    + "To fully revoke access, remove this site in your wallet's connected-sites settings.</p>");
}

$("connectBtn").addEventListener("click", () => {
  if (walletAccount) refreshWalletInfo(); else connectWallet();
});
$("disconnectBtn").addEventListener("click", disconnectWallet);

if (window.ethereum && window.ethereum.on) {
  window.ethereum.on("accountsChanged", (accounts) => {
    walletAccount = accounts && accounts.length ? accounts[0] : null;
    setWalletUI();
    if (walletAccount) refreshWalletInfo();
    else walletPanel("<h3>Wallet locked or disconnected</h3><p>Click Connect Wallet to reconnect.</p>", true);
  });
  window.ethereum.on("chainChanged", () => { if (walletAccount) refreshWalletInfo(); });
}
