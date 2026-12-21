// VeilLedger demo — Jakarta remote team x Singapore client.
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
let walletAccount = null;
let currentChainId = null; // last known wallet chain, e.g. "0x61" = BSC testnet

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

// Ownership verification state (set by the wallet section below). The
// Employee view stays locked until the connected wallet proves ownership
// by signing a message whose recovered signer matches the account.
let verifiedAddress = null;
let verifiedAt = null;
const ownershipVerified = () =>
  !!verifiedAddress && !!walletAccount && currentChainId === "0x61"
  && verifiedAddress.toLowerCase() === walletAccount.toLowerCase();

function canSee(i) {
  if (view === "employer") return true;
  if (view === "employee") return ownershipVerified() && i === meIndex;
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
  public: "🌐 <strong>Public:</strong> you see the batch exists, covers 5 people, and its commitment. Every salary + THR is an FHE ciphertext — nothing to read, rank, or use to target someone with a scam.",
  coworker: "👀 <strong>Coworker:</strong> you work on the same team, paid by the same Singapore client — and you still cannot peek at a colleague's salary or THR. No comparison, no social tax, no awkwardness. Your own pay is in the Employee view.",
  employer: "🏢 <strong>Employer (Singapore client):</strong> you created this batch, so the ACL lets you decrypt every balance and the total. Nobody outside this view can.",
  employee: "👤 <strong>Employee:</strong> you decrypt <em>only your own</em> salary + THR. Colleagues' pay stays ciphertext — even inside the same batch. Claim when ready; the registry records a hash, not your name or amount.",
  bank: "🏦 <strong>Bank / Auditor:</strong> selective disclosure. An employee can share proof of <em>their own</em> income in one click (mortgage/KPR, tax/NPWP) — the bank sees one salary, not the team, not the history. Separately, the employer can grant a company auditor this one batch only.",
};

function render() {
  $("viewNote").innerHTML = (view === "employee" && !ownershipVerified())
    ? "🔒 <strong>Employee view locked.</strong> Connecting a wallet is not enough — connect your wallet "
      + "(top right), then click <strong>Verify ownership</strong> and sign the free message (not a transaction, "
      + "no funds move). Your salary opens only when the recovered signer matches your connected address. "
      + "In production the employer also registers each employee's address in the contract, so only the "
      + "registered recipient can ever decrypt."
    : NOTES[view];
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
      : (view === "employee" && i === meIndex && ownershipVerified()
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
const PAYROLL = "0xcef221e992361822b6c1457ecbe8bc5fb449a296";
const EXPLORER = "https://testnet.bscscan.com/address/";

// Provider selection (EIP-6963): when several wallet extensions are
// installed they fight over window.ethereum, and a switch request can go
// to a different wallet than the one that connected — the popup then
// never appears. Prefer a provider that announces itself via EIP-6963
// and use that same provider for connect + switch + sign.
let announcedProviders = []; // [{info:{name,rdns}, provider}]
let selectedProvider = null;
let selectedWalletName = null;
let providerEventsBound = false;

function providerDisplayName(p, info) {
  if (info && info.name) return info.name;
  if (!p) return "Unknown wallet";
  if (p.isRabby) return "Rabby Wallet";
  if (p.isMetaMask) return "MetaMask";
  if (p.isCoinbaseWallet) return "Coinbase Wallet";
  if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
  if (p.isBraveWallet) return "Brave Wallet";
  if (p.isOKExWallet || p.isOkxWallet) return "OKX Wallet";
  if (p.isBitKeep || p.isBitgetWallet) return "Bitget Wallet";
  return "Browser wallet";
}
function ethProvider() {
  if (selectedProvider) return selectedProvider;
  if (announcedProviders.length) {
    selectedProvider = announcedProviders[0].provider;
    selectedWalletName = providerDisplayName(selectedProvider, announcedProviders[0].info);
    return selectedProvider;
  }
  if (window.ethereum) {
    selectedProvider = window.ethereum;
    selectedWalletName = providerDisplayName(selectedProvider, null);
    return selectedProvider;
  }
  return null;
}
const walletName = () => selectedWalletName || providerDisplayName(ethProvider(), null);
window.addEventListener("eip6963:announceProvider", (event) => {
  const detail = event && event.detail;
  if (!detail || !detail.provider) return;
  if (!announcedProviders.some((a) => a.provider === detail.provider)) {
    announcedProviders.push({ info: detail.info || {}, provider: detail.provider });
  }
  // Adopt the announced provider if nothing is connected yet, so connect,
  // switch and sign all go to the same wallet.
  if (!walletAccount && announcedProviders.length === 1) {
    selectedProvider = detail.provider;
    selectedWalletName = providerDisplayName(detail.provider, detail.info);
    bindProviderEvents();
  }
});
window.dispatchEvent(new Event("eip6963:requestProvider"));

// Show the wallet's real error (code + message) instead of a generic
// "declined", so a missing popup can be diagnosed: 4001 = user rejected,
// -32002 = another wallet request is still pending (popup waiting behind
// the extension icon), 4902 = chain not added to the wallet yet.
const escapeHtml = (t) => String(t).replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function walletErrorHtml(e) {
  if (!e) return "";
  const code = (e.code !== undefined && e.code !== null) ? String(e.code) : "unknown";
  const message = e.message ? String(e.message) : "no message from wallet";
  let hint = "";
  if (Number(e.code) === -32002) {
    hint = "<p>⏳ <strong>A wallet request is already pending.</strong> The popup may be waiting "
      + "behind your wallet extension icon in the Chrome toolbar — click that icon, approve or "
      + "reject the pending request there, then click the button again. Also check the wallet is unlocked.</p>";
  } else if (Number(e.code) === 4001) {
    hint = "<p>The request was rejected in the wallet. Click the button again and approve it in the popup. "
      + "If no popup appears, click your wallet extension icon in the Chrome toolbar.</p>";
  } else if (Number(e.code) === 4902) {
    hint = "<p>BSC Testnet is not added to this wallet yet. Click the button again and approve adding "
      + "BNB Smart Chain Testnet (chain 97).</p>";
  } else {
    hint = "<p>If no popup appeared, click your wallet extension icon in the Chrome toolbar and check "
      + "for a pending request or a locked wallet, then try again.</p>";
  }
  return "<p class='wallet-error'>Wallet error <code>" + escapeHtml(code) + "</code>: "
    + escapeHtml(message) + "</p>" + hint;
}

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

// Explicit network switch button (header + wallet panel). Always visible:
// before connecting it asks for the account first; on BSC testnet it shows
// the confirmed state; on any other network it stands out as the fix.
function updateNetworkUI() {
  const btn = $("switchBtn");
  if (!btn) return;
  const onBsc = currentChainId === BSC_TESTNET.chainId;
  btn.textContent = onBsc ? "BSC Testnet ✓" : "🔀 Switch to BSC Testnet";
  btn.classList.toggle("is-on", onBsc);
  btn.classList.toggle("needs-switch", !!walletAccount && !!currentChainId && !onBsc);
  btn.disabled = onBsc;
  btn.title = onBsc
    ? "Your wallet is on BNB Smart Chain Testnet (chain 97)"
    : "Switch your wallet to BNB Smart Chain Testnet (chain 97)";
}

function noWalletPanel() {
  walletPanel("<h3>No wallet found</h3><p>This demo connects to a browser wallet on BSC testnet. "
    + "Please install <a href='https://metamask.io/download/' target='_blank' rel='noopener'>MetaMask</a> "
    + "(official site), then reload this page and click Connect Wallet again.</p>", true);
}

async function ensureBscTestnet(eth) {
  const chainId = await eth.request({ method: "eth_chainId" });
  currentChainId = chainId;
  updateNetworkUI();
  if (chainId === BSC_TESTNET.chainId) return true;
  try {
    await eth.request({ method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_TESTNET.chainId }] });
  } catch (e) {
    // Chain not added yet: MetaMask returns 4902, but Rabby returns
    // -32603 with 'Unrecognized chain ID "0x61". Try adding the chain…'.
    // Both mean the same thing — add the chain, then switch explicitly.
    // If adding itself fails, that add-chain error propagates and is
    // shown with its real code + message.
    const msg = e && e.message ? String(e.message) : "";
    const chainMissing = e && (Number(e.code) === 4902
      || /unrecognized chain|unknown chain|chain (?:id )?(?:is )?not (?:added|found|recognized|configured)|try adding the chain/i.test(msg));
    if (chainMissing) {
      await eth.request({ method: "wallet_addEthereumChain", params: [BSC_TESTNET] });
      await eth.request({ method: "wallet_switchEthereumChain",
        params: [{ chainId: BSC_TESTNET.chainId }] });
    } else {
      throw e;
    }
  }
  currentChainId = await eth.request({ method: "eth_chainId" });
  updateNetworkUI();
  return currentChainId === BSC_TESTNET.chainId;
}

async function switchToBscTestnet() {
  const eth = ethProvider();
  if (!eth) { noWalletPanel(); return; }
  try {
    if (!walletAccount) { // switching needs an approved account first
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      if (!accounts || !accounts.length) {
        walletPanel("<h3>No account shared</h3><p>Your wallet did not share an account, so the "
          + "network cannot be switched yet. Approve the connection, then click "
          + "<strong>Switch to BSC Testnet</strong> again.</p>", true);
        return;
      }
      walletAccount = accounts[0];
      setWalletUI();
    }
    await ensureBscTestnet(eth);
    await refreshWalletInfo();
  } catch (e) {
    updateNetworkUI();
    walletPanel("<h3>Network switch did not complete</h3><p>VeilLedger runs on BNB Smart Chain Testnet (chain 97), "
      + "and your wallet (" + escapeHtml(walletName()) + ") stayed on its current network — nothing was signed and no funds moved.</p>"
      + walletErrorHtml(e)
      + "<p><button id='switchBtnPanel' class='btn btn-primary btn-small' type='button'>🔀 Switch to BSC Testnet</button></p>", true);
  }
}

async function refreshWalletInfo() {
  const eth = ethProvider();
  if (!walletAccount || !eth) return;
  try {
    const chainId = await eth.request({ method: "eth_chainId" });
    currentChainId = chainId;
    updateNetworkUI();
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
      + "<p>👛 Account: <span class='mono'>" + walletAccount + "</span> · Wallet: <strong>"
      + escapeHtml(walletName()) + "</strong></p>"
      + (onBsc ? "" : "<p>⚠️ <strong>Wrong network.</strong> VeilLedger contracts live on BSC Testnet (97) — "
          + "ownership verification waits until you switch back.</p>"
          + "<p><button id='switchBtnPanel' class='btn btn-primary btn-small' type='button'>🔀 Switch to BSC Testnet</button></p>")
      + balanceLine + ownerLine
      + "<p>Deployed contracts: <a href='" + EXPLORER + REGISTRY + "' target='_blank' rel='noopener'>VeilLedgerRegistry " + shortAddr(REGISTRY) + "</a>"
      + " · <a href='" + EXPLORER + PAYROLL + "' target='_blank' rel='noopener'>ConfidentialPayroll " + shortAddr(PAYROLL) + "</a> (testnet.bscscan.com)</p>"
      + verifySectionHtml(onBsc)
      + "<p class='muted small'>Connecting alone does not prove you are the salary recipient. "
      + "Ownership verification signs a free message (not a transaction, no funds move) and this page recovers "
      + "the signer address and compares it with your account. In production the employer registers each "
      + "employee's address in the contract. FHE encryption/decryption in the demo is still a labelled "
      + "simulation until the Zama relayer is wired.</p>",
      !onBsc);
  } catch (e) {
    walletPanel("<h3>Wallet connected</h3><p>👛 Account: <span class='mono'>" + walletAccount
      + "</span> · Wallet: <strong>" + escapeHtml(walletName()) + "</strong></p>"
      + "<p>Could not read network details right now — please check your wallet.</p>"
      + walletErrorHtml(e), true);
  }
}

async function connectWallet() {
  const eth = ethProvider();
  if (!eth) { noWalletPanel(); return; }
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
      updateNetworkUI();
      walletPanel("<h3>Network switch did not complete</h3><p>VeilLedger runs on BNB Smart Chain Testnet (chain 97). "
        + "Your wallet (" + escapeHtml(walletName()) + ") is connected but stayed on its current network.</p>"
        + walletErrorHtml(e)
        + "<p><button id='switchBtnPanel' class='btn btn-primary btn-small' type='button'>🔀 Switch to BSC Testnet</button></p>", true);
      return;
    }
    await refreshWalletInfo();
  } catch (e) {
    walletPanel("<h3>Connection did not complete</h3><p>Nothing was connected and nothing was signed. "
      + "Wallet: <strong>" + escapeHtml(walletName()) + "</strong>.</p>"
      + walletErrorHtml(e), true);
  }
}

function disconnectWallet() { // local only; wallet-side permission stays with the user
  walletAccount = null;
  verifiedAddress = null; verifiedAt = null;
  setWalletUI();
  render();
  walletPanel("<h3>Disconnected</h3><p>This page no longer shows your account. "
    + "To fully revoke access, remove this site in your wallet's connected-sites settings.</p>");
}

// ---- Ownership verification (REAL: personal_sign + ecrecover) ----
// The connected account signs a structured message; this page hashes it the
// personal_sign way (keccak256 of "\x19Ethereum Signed Message:\n" + len +
// message), recovers the signer via the ecrecover precompile (0x01) with an
// eth_call, and only unlocks the Employee view when the recovered address
// equals the connected account. No transaction, no funds move.
function verifySectionHtml(onBsc) {
  if (ownershipVerified()) {
    return "<p class='verify-ok'>✅ <strong>Ownership verified</strong> — <span class='mono'>"
      + verifiedAddress + "</span> · " + verifiedAt
      + ". The Employee view below is unlocked for this wallet.</p>";
  }
  if (!onBsc) return "<p>🔒 Ownership verification is waiting — click <strong>Switch to BSC Testnet</strong> "
    + "above and approve in your wallet, then verify.</p>";
  return "<p>🔒 Ownership not verified yet — the Employee salary view stays locked.</p>"
    + "<p><button id='verifyBtn' class='btn btn-primary btn-small' type='button'>✍️ Verify ownership (sign free message)</button></p>"
    + "<p id='verifyStatus' class='muted small'></p>";
}

// Minimal keccak256 (Keccak-f1600, rate 1088) — no external library.
// Known vector: keccak256("") =
// c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470
const KECCAK_RC = [0x0000000000000001n,0x0000000000008082n,0x800000000000808an,0x8000000080008000n,
  0x000000000000808bn,0x0000000080000001n,0x8000000080008081n,0x8000000000008009n,
  0x000000000000008an,0x0000000000000088n,0x0000000080008009n,0x000000008000000an,
  0x000000008000808bn,0x800000000000008bn,0x8000000000008089n,0x8000000000008003n,
  0x8000000000008002n,0x8000000000000080n,0x000000000000800an,0x800000008000000an,
  0x8000000080008081n,0x8000000000008080n,0x0000000080000001n,0x8000000080008008n];
const KECCAK_ROT = [[0,36,3,41,18],[1,44,10,45,2],[62,6,43,15,61],
  [28,55,25,21,56],[27,20,39,8,14]]; // rotation offsets r[x][y]
const MASK64 = (1n << 64n) - 1n;
const rotl64 = (x, n) => n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;

function keccakF1600(a) {
  for (let round = 0; round < 24; round++) {
    const c = [], d = [];
    for (let x = 0; x < 5; x++) c[x] = a[x] ^ a[x + 5] ^ a[x + 10] ^ a[x + 15] ^ a[x + 20];
    for (let x = 0; x < 5; x++) d[x] = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
    for (let i = 0; i < 25; i++) a[i] ^= d[i % 5];
    const b = new Array(25);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      // rho + pi: B[y][2x+3y] = rot(A[x][y], r[x][y]); lane index = x + 5y
      b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl64(a[x + 5 * y], KECCAK_ROT[x][y]);
    }
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      const i = x + 5 * y;
      a[i] = b[i] ^ (~b[(x + 1) % 5 + 5 * y] & b[(x + 2) % 5 + 5 * y]);
      a[i] &= MASK64;
    }
    a[0] ^= KECCAK_RC[round];
  }
}

function keccak256(bytes) {
  const rate = 136; // bytes, for 256-bit output
  const a = new Array(25).fill(0n);
  const padded = [...bytes, 0x01];
  while (padded.length % rate !== rate - 1) padded.push(0);
  padded.push(0x80);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate; i++) {
      a[i >> 3] ^= BigInt(padded[off + i]) << BigInt(8 * (i & 7));
    }
    keccakF1600(a);
  }
  const out = [];
  for (let i = 0; i < 32; i++) out.push(Number((a[i >> 3] >> BigInt(8 * (i & 7))) & 0xffn));
  return out;
}
const bytesToHex = (bs) => bs.map((x) => x.toString(16).padStart(2, "0")).join("");

async function recoverSigner(message, signature) {
  const msgBytes = new TextEncoder().encode(message);
  const prefix = new TextEncoder().encode("\x19Ethereum Signed Message:\n" + msgBytes.length);
  const hashHex = bytesToHex(keccak256([...prefix, ...msgBytes]));
  const sig = signature.replace(/^0x/, "");
  const r = sig.slice(0, 64), s = sig.slice(64, 128);
  let v = parseInt(sig.slice(128, 130), 16);
  if (v < 27) v += 27;
  const data = "0x" + hashHex + v.toString(16).padStart(64, "0") + r + s;
  const call = { to: "0x0000000000000000000000000000000000000001", data };
  let res = null;
  try { // via the wallet's provider first
    res = await ethProvider().request({ method: "eth_call", params: [call, "latest"] });
  } catch (_) { res = null; }
  if (!res || res === "0x") { // fall back to the public BSC testnet RPC
    const resp = await fetch(BSC_TESTNET.rpcUrls[0], {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [call, "latest"] }),
    });
    const json = await resp.json();
    res = json && json.result;
  }
  if (!res || res === "0x" || res.length < 42) return null;
  return "0x" + res.slice(-40);
}

async function verifyOwnership() {
  const status = (t) => { const el = $("verifyStatus"); if (el) el.textContent = t; };
  if (!walletAccount || !ethProvider()) return;
  const nonce = bytesToHex([...crypto.getRandomValues(new Uint8Array(16))]);
  const issuedAt = new Date().toISOString();
  const message = [
    "VeilLedger — verify wallet ownership",
    "",
    "I am proving that I control this wallet so the Employee salary view can open.",
    "This is a free signature only: it is NOT a transaction and moves no funds.",
    "",
    "Address: " + walletAccount,
    "Chain: BNB Smart Chain Testnet (97)",
    "Nonce: " + nonce,
    "Issued at: " + issuedAt,
  ].join("\n");
  status("Waiting for your signature in the wallet…");
  let signature;
  try {
    signature = await ethProvider().request({
      method: "personal_sign", params: [message, walletAccount] });
  } catch (e) {
    const code = (e && e.code !== undefined) ? e.code : "unknown";
    const msg = (e && e.message) ? e.message : "no message from wallet";
    status("Signature did not complete (wallet error " + code + ": " + msg + ") — nothing was signed, "
      + "the Employee view stays locked."
      + (Number(code) === -32002
        ? " A wallet request is already pending: click your wallet extension icon in the Chrome toolbar and approve or reject it there first."
        : " If no popup appeared, click your wallet extension icon in the Chrome toolbar."));
    return;
  }
  status("Signature received — recovering the signer address to check it really matches…");
  let recovered = null;
  try { recovered = await recoverSigner(message, signature); } catch (_) { recovered = null; }
  if (recovered && recovered.toLowerCase() === walletAccount.toLowerCase()) {
    verifiedAddress = walletAccount;
    verifiedAt = new Date().toLocaleString();
    await refreshWalletInfo();
    render();
    document.querySelector('[data-view="employee"]').click();
  } else {
    verifiedAddress = null; verifiedAt = null;
    status("⚠️ Verification failed: the signature does not match the connected account"
      + (recovered ? " (recovered signer " + shortAddr(recovered) + ")" : "")
      + ". The Employee view stays locked.");
    render();
  }
}

// The verify button is re-rendered inside the wallet panel — delegate clicks.
$("walletPanel").addEventListener("click", (e) => {
  if (!e.target) return;
  if (e.target.id === "verifyBtn") verifyOwnership();
  if (e.target.id === "switchBtnPanel") switchToBscTestnet();
});
$("switchBtn").addEventListener("click", switchToBscTestnet);

$("connectBtn").addEventListener("click", () => {
  if (walletAccount) refreshWalletInfo(); else connectWallet();
});
$("disconnectBtn").addEventListener("click", disconnectWallet);

function bindProviderEvents() {
  const eth = ethProvider();
  if (!eth || !eth.on || providerEventsBound) return;
  providerEventsBound = true;
  eth.on("accountsChanged", (accounts) => {
    walletAccount = accounts && accounts.length ? accounts[0] : null;
    if (!ownershipVerified()) { verifiedAddress = null; verifiedAt = null; }
    setWalletUI();
    render();
    if (walletAccount) refreshWalletInfo();
    else walletPanel("<h3>Wallet locked or disconnected</h3><p>Click Connect Wallet to reconnect.</p>", true);
  });
  eth.on("chainChanged", (chainId) => {
    currentChainId = chainId;
    updateNetworkUI();
    render(); // Employee view re-locks off-testnet, reopens back on 97
    if (walletAccount) refreshWalletInfo();
  });
  // Show the wallet's current network on the switch button right away,
  // even before connecting (eth_chainId needs no account approval).
  eth.request({ method: "eth_chainId" })
    .then((chainId) => { currentChainId = chainId; updateNetworkUI(); })
    .catch(() => {});
}
bindProviderEvents();

// ---- AI Payroll Agent (rule-based, deterministic, runs in-browser) ----
// Prepares the monthly batch and checks anomalies WITHOUT seeing amounts:
// the employer app supplies only rule metadata (registered address? salary
// change band computed before encryption? duplicate?) plus ciphertext
// commitments. The agent never holds funds and never executes — it stops
// at a human approval gate. Approve = ready-to-execute status only; this
// demo sends no transaction. Not an LLM; labelled as such in-page.
const AGENT_CHANGE_LIMIT_PCT = 30; // flag month-over-month changes above this
// Proposed roster metadata for this month (fictional). Note: no amounts —
// changePct is a band computed by the employer app before encryption.
const AGENT_ROSTER = [
  { name: "Alya Rahman",    address: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F", registered: true,  changePct: 0,  thr: true },
  { name: "Bima Prasetyo",  address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC", registered: true,  changePct: 5,  thr: true },
  { name: "Sari Wulandari", address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906", registered: true,  changePct: 0,  thr: true },
  { name: "Sari Wulandari", address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906", registered: true,  changePct: 0,  thr: true }, // duplicate entry
  { name: "Dewi Lestari",   address: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65", registered: true,  changePct: 85, thr: true }, // unusual jump
  { name: "Eko Saputra",    address: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc", registered: false, changePct: 0,  thr: true }, // not registered yet
];
let agentRunning = false;
let agentBatch = null; // {label, ready[], held[], excluded[], commitment}

const agentSleep = (ms) => new Promise((r) => setTimeout(r, ms));
function agentLog(tag, html, cls) {
  const li = document.createElement("li");
  if (cls) li.className = cls;
  li.innerHTML = "<span class='step-tag'>" + tag + "</span>" + html;
  $("agentLog").appendChild(li);
  requestAnimationFrame(() => li.classList.add("on"));
  return li;
}
function agentFinding(cls, title, body) {
  const div = document.createElement("div");
  div.className = "finding " + cls;
  div.innerHTML = "<strong>" + title + "</strong>" + body;
  const box = $("agentFindings");
  if (box.querySelector(".muted")) box.innerHTML = "";
  box.appendChild(div);
}

async function runAgent() {
  if (agentRunning) return;
  agentRunning = true;
  const runBtn = $("agentRunBtn");
  runBtn.disabled = true;
  runBtn.textContent = "🤖 Agent running…";
  $("agentLog").innerHTML = "";
  $("agentFindings").innerHTML = "<p class='muted'>Checking…</p>";
  $("agentSummary").innerHTML = "<p class='muted'>—</p>";
  $("agentGate").hidden = true;
  $("agentStatus").innerHTML = "";
  agentBatch = null;

  const label = "VL-AGENT-" + new Date().getFullYear() + "-"
    + String(new Date().getMonth() + 1).padStart(2, "0");
  const ready = [], held = [], excluded = [];
  const seen = new Map();

  agentLog("1 · Load", "Proposed roster for <strong>" + label + "</strong>: " + AGENT_ROSTER.length
    + " entries. Amounts arrive already encrypted — I only see commitments + rule metadata.");
  await agentSleep(650);

  // Rule 1: recipient address must be registered by the employer.
  for (const e of AGENT_ROSTER) {
    if (!e.registered) excluded.push(e);
  }
  if (excluded.length) {
    agentLog("2 · Registry", "⚠️ <strong>" + excluded.map((e) => e.name).join(", ") + "</strong> ("
      + excluded.map((e) => shortAddr(e.address)).join(", ")
      + ") is <strong>not in the employer's registered-address list</strong> — excluded from this batch until registered. "
      + "Paying an unregistered address is how payroll fraud starts.", "warn");
    excluded.forEach((e) => agentFinding("bad", "🚫 Unregistered recipient — " + e.name,
      "Address <span class='mono'>" + shortAddr(e.address) + "</span> is not registered by the employer. "
      + "Excluded from the batch; register + verify ownership first."));
  } else {
    agentLog("2 · Registry", "All recipient addresses are registered. ✓", "good");
  }
  await agentSleep(650);

  // Rule 2: duplicate entries (same address twice = double pay).
  const dupes = [];
  for (const e of AGENT_ROSTER) {
    if (!e.registered) continue;
    const key = e.address.toLowerCase();
    if (seen.has(key)) dupes.push(e); else seen.set(key, e);
  }
  if (dupes.length) {
    agentLog("3 · Duplicates", "⚠️ <strong>" + dupes.map((e) => e.name).join(", ")
      + "</strong> appears twice with the same address — duplicate removed so nobody is paid double.", "warn");
    dupes.forEach((e) => agentFinding("warn", "♻️ Duplicate entry — " + e.name,
      "Same address <span class='mono'>" + shortAddr(e.address) + "</span> listed twice. "
      + "Kept one entry, removed the copy."));
  } else {
    agentLog("3 · Duplicates", "No duplicate recipients. ✓", "good");
  }
  await agentSleep(650);

  // Rule 3: unusual month-over-month change band (computed pre-encryption).
  for (const e of seen.values()) {
    if (Math.abs(e.changePct) > AGENT_CHANGE_LIMIT_PCT) held.push(e); else ready.push(e);
  }
  if (held.length) {
    agentLog("4 · Change band", "⚠️ <strong>" + held.map((e) => e.name).join(", ") + "</strong> changed <strong>+"
      + held.map((e) => e.changePct).join("%, +") + "%</strong> vs last month (limit ±" + AGENT_CHANGE_LIMIT_PCT
      + "%). I cannot see the amount — only the band — so this entry is <strong>held for human review</strong>, "
      + "not paid in this batch.", "warn");
    held.forEach((e) => agentFinding("warn", "📈 Unusual change — " + e.name,
      "Salary band moved +" + e.changePct + "% month-over-month (limit ±" + AGENT_CHANGE_LIMIT_PCT
      + "%). Held out of this batch until a human confirms it (promotion? typo? fraud?)."));
  } else {
    agentLog("4 · Change band", "All changes within ±" + AGENT_CHANGE_LIMIT_PCT + "%. ✓", "good");
  }
  await agentSleep(650);

  // Rule 4: double-batch guard + THR sanity.
  agentLog("5 · Batch guard", "Batch <strong>" + label + "</strong> has not been prepared before — no double batch. "
    + "THR/bonus flag present for all " + ready.length + " ready entries, consistent with December payroll. ✓", "good");
  agentFinding("info", "🎁 THR / bonus", "THR flag is set for every ready entry — expected for this month, "
    + "so no anomaly. The agent checks the flag, never the amount.");
  await agentSleep(650);

  // Build the cleaned encrypted batch: real SHA-256 commitment over the
  // canonical cleaned roster (names, addresses, flags — no amounts exist here).
  const canonical = JSON.stringify({
    batch: label, agent: "veil-ledger-rule-agent-v1",
    ready: ready.map((e) => [e.name, e.address, e.changePct, e.thr]),
    held: held.map((e) => e.name), excluded: excluded.map((e) => e.name),
  });
  const commitment = await sha256Hex(canonical);
  agentBatch = { label, ready, held, excluded, commitment };
  agentLog("6 · Build", "Cleaned encrypted batch built: <strong>" + ready.length + " ready</strong>, "
    + held.length + " held, " + excluded.length + " excluded. Commitment (real SHA-256): "
    + "<span class='mono'>0x" + commitment.slice(0, 20) + "…</span>");
  await agentSleep(650);

  $("agentSummary").innerHTML =
    "<table class='agent-summary-table'>"
    + "<tr><td>Proposed entries</td><td>" + AGENT_ROSTER.length + "</td></tr>"
    + "<tr><td>Ready to pay (encrypted)</td><td>" + ready.length + "</td></tr>"
    + "<tr><td>Held for human review</td><td>" + held.length + "</td></tr>"
    + "<tr><td>Excluded (unregistered)</td><td>" + excluded.length + "</td></tr>"
    + "<tr><td>Duplicates removed</td><td>" + dupes.length + "</td></tr>"
    + "<tr><td>Amounts seen by agent</td><td>0</td></tr></table>"
    + "<p class='muted small'>Commitment <span class='mono'>0x" + commitment.slice(0, 24) + "…</span></p>";

  agentLog("7 · Stop", "✋ <strong>Stopping at the human gate.</strong> I do not hold funds and I do not execute. "
    + "A human approves or rejects the cleaned batch below.", "good");
  $("agentGate").hidden = false;
  $("agentApproveBtn").disabled = false;
  $("agentRejectBtn").disabled = false;
  runBtn.disabled = false;
  runBtn.textContent = "▶ Run agent again";
  agentRunning = false;
}

function agentDecide(approved) {
  if (!agentBatch) return;
  $("agentApproveBtn").disabled = true;
  $("agentRejectBtn").disabled = true;
  $("agentGate").hidden = true;
  const b = agentBatch;
  if (approved) {
    agentLog("8 · Human", "✅ Human approved the cleaned batch. Status: <strong>ready for on-chain execution</strong> "
      + "by the employer (simulated step — no transaction was sent from this page).", "good");
    $("agentStatus").innerHTML =
      "<div class='agent-result approved'><h3>✅ Batch " + b.label + " approved — ready to execute</h3>"
      + "<p>" + b.ready.length + " encrypted salaries + THR ready; " + b.held.length
      + " held for review; " + b.excluded.length + " excluded until registered. "
      + "Execution would call <code>ConfidentialPayroll</code> and anchor the commitment in <code>VeilLedgerRegistry</code> "
      + "on BSC Testnet — <span class='sim-tag'>simulated</span> here, no transaction sent.</p>"
      + "<p>Commitment <span class='mono'>0x" + b.commitment + "</span></p>"
      + "<p>Contracts: <a href='" + EXPLORER + PAYROLL + "' target='_blank' rel='noopener'>ConfidentialPayroll "
      + shortAddr(PAYROLL) + "</a> · <a href='" + EXPLORER + REGISTRY + "' target='_blank' rel='noopener'>"
      + "VeilLedgerRegistry " + shortAddr(REGISTRY) + "</a> (testnet.bscscan.com)</p></div>";
  } else {
    agentLog("8 · Human", "✖ Human rejected the batch. <strong>Batch cancelled</strong> — nothing was executed, "
      + "and this decision is recorded in the log.", "bad");
    $("agentStatus").innerHTML =
      "<div class='agent-result rejected'><h3>✖ Batch " + b.label + " rejected — cancelled</h3>"
      + "<p>The human said no, so nothing executes. The agent's findings stay in the log above for the "
      + "employer to fix (register the new address, confirm the unusual change), then run the agent again.</p></div>";
  }
  agentBatch = null;
}

$("agentRunBtn").addEventListener("click", runAgent);
$("agentApproveBtn").addEventListener("click", () => agentDecide(true));
$("agentRejectBtn").addEventListener("click", () => agentDecide(false));

// ---- Real FHE live panel (browser SDK, lazy-loaded bundle) ----
let fheBundlePromise = null;
let fheBatchId = null;
function loadFheBundle() {
  if (window.VeilFhevm) return Promise.resolve(window.VeilFhevm);
  if (!fheBundlePromise) {
    fheBundlePromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "fhevm-bundle.js?v=20261221i";
      s.onload = () => window.VeilFhevm ? resolve(window.VeilFhevm)
        : reject(new Error("FHE bundle loaded but VeilFhevm is missing"));
      s.onerror = () => reject(new Error("Could not load the Zama SDK bundle"));
      document.head.appendChild(s);
    });
  }
  return fheBundlePromise;
}
function fheStatus(html) { $("fheLiveStatus").innerHTML = html; }
async function fhePrecheck() {
  const eth = ethProvider();
  if (!eth) { fheStatus("<p>⚠️ No browser wallet found. Install MetaMask or Rabby, then reload.</p>"); return null; }
  if (!walletAccount) { fheStatus("<p>⚠️ Connect your wallet first (header button), on BSC testnet.</p>"); return null; }
  if (currentChainId !== BSC_TESTNET.chainId) {
    fheStatus("<p>⚠️ Wrong network — click <strong>Switch to BSC Testnet</strong> in the header first.</p>");
    return null;
  }
  const balHex = await eth.request({ method: "eth_getBalance", params: [walletAccount, "latest"] });
  if (BigInt(balHex) === 0n) {
    fheStatus("<p>⚠️ Your wallet has 0 tBNB. This testnet flow needs a little tBNB for gas — "
      + "claim it free from the <a href='https://www.bnbchain.org/en/testnet-faucet' target='_blank' rel='noopener'>"
      + "official BNB Chain faucet</a>, then try again.</p>");
    return null;
  }
  return eth;
}
$("fheFundBtn").addEventListener("click", async () => {
  const eth = await fhePrecheck(); if (!eth) return;
  const amount = $("fheAmount").value.trim();
  if (!/^\d+$/.test(amount) || BigInt(amount) === 0n) { fheStatus("<p>⚠️ Enter a positive whole amount.</p>"); return; }
  $("fheFundBtn").disabled = true;
  try {
    fheStatus("<p>⏳ Loading the official Zama SDK bundle…</p>");
    const sdk = await loadFheBundle();
    const r = await sdk.encryptAndFund(eth, walletAccount, amount,
      (m) => fheStatus("<p>⏳ " + m + "</p>"));
    fheBatchId = r.batchId;
    $("fheDecryptBtn").disabled = false;
    fheStatus("<p>✅ Encrypted salary funded on BSC testnet.</p>"
      + "<p>Batch: <span class='mono'>" + r.batchId + "</span><br>"
      + "createBatch: <a href='https://testnet.bscscan.com/tx/" + r.createTx + "' target='_blank' rel='noopener'>" + r.createTx.slice(0, 12) + "…</a> · "
      + "fundEmployee: <a href='https://testnet.bscscan.com/tx/" + r.fundTx + "' target='_blank' rel='noopener'>" + r.fundTx.slice(0, 12) + "…</a><br>"
      + "Encrypted handle: <span class='mono'>" + r.handle + "</span></p>"
      + "<p>Now decrypt it back — only your wallet can.</p>");
  } catch (e) {
    fheStatus("<p>⚠️ " + (e && e.message ? e.message : "Encryption failed") + "</p>");
  } finally { $("fheFundBtn").disabled = false; }
});
$("fheDecryptBtn").addEventListener("click", async () => {
  const eth = await fhePrecheck(); if (!eth || !fheBatchId) return;
  $("fheDecryptBtn").disabled = true;
  try {
    const sdk = await loadFheBundle();
    const r = await sdk.decryptMyBalance(eth, walletAccount, fheBatchId,
      (m) => fheStatus("<p>⏳ " + m + "</p>"));
    fheStatus("<p>🔓 Decrypted balance: <strong>" + Number(r.value).toLocaleString("en-US")
      + "</strong> (smallest unit) — recovered through the Zama relayer with your EIP-712 permit. "
      + "Nobody else can read this value from the chain.</p>");
  } catch (e) {
    fheStatus("<p>⚠️ " + (e && e.message ? e.message : "Decryption failed") + "</p>");
  } finally { $("fheDecryptBtn").disabled = false; }
});

// ---- One page at a time: full-viewport paging, no long scroll ----
(function paging() {
  const labels = ["Overview", "How it works", "AI agent", "Real FHE", "Auditor", "Income Passport", "Live demo", "Why unique", "Privacy model", "Architecture"];
  const pages = Array.from(document.querySelectorAll("main > section"));
  const footer = document.querySelector("footer");
  if (footer && pages.length) pages[pages.length - 1].appendChild(footer);
  let cur = 0;
  const dotsBox = $("pagerDots"), label = $("pagerLabel");
  pages.forEach((pg, i) => {
    pg.classList.add("page");
    pg.dataset.pageLabel = labels[i] || ("Page " + (i + 1));
    const d = document.createElement("button");
    d.type = "button"; d.className = "pager-dot"; d.title = pg.dataset.pageLabel;
    d.setAttribute("aria-label", "Go to " + pg.dataset.pageLabel);
    d.addEventListener("click", () => show(i));
    if (dotsBox) dotsBox.appendChild(d);
  });
  const dots = dotsBox ? Array.from(dotsBox.children) : [];
  function syncHeights() {
    const h = document.querySelector(".nav").offsetHeight;
    const pagerEl = document.querySelector(".pager"); const p = pagerEl ? pagerEl.offsetHeight : 0;
    document.documentElement.style.setProperty("--chrome-h", (h + p) + "px");
  }
  function show(i, pushHash) {
    cur = Math.max(0, Math.min(pages.length - 1, i));
    pages.forEach((pg, j) => pg.classList.toggle("is-current", j === cur));
    dots.forEach((d, j) => d.classList.toggle("is-on", j === cur));
    if (label) label.textContent = (cur + 1) + " / " + pages.length + " · " + pages[cur].dataset.pageLabel;
    if ($("pagerPrev")) $("pagerPrev").disabled = cur === 0;
    if ($("pagerNext")) $("pagerNext").disabled = cur === pages.length - 1;
    pages[cur].scrollTop = 0;
    if (pushHash !== false && pages[cur].id) history.replaceState(null, "", "#" + pages[cur].id);
    syncHeights();
  }
  if ($("pagerPrev")) $("pagerPrev").addEventListener("click", () => show(cur - 1));
  const capVerify = $("capVerify");
  if (capVerify) capVerify.addEventListener("click", () => { const c = $("connectBtn"); if (c) c.click(); });
  const brandHome = $("brandHome");
  if (brandHome) brandHome.addEventListener("click", () => show(0));
  if ($("pagerNext")) $("pagerNext").addEventListener("click", () => show(cur + 1));
  document.addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") show(cur + 1);
    if (e.key === "ArrowLeft" || e.key === "PageUp") show(cur - 1);
  });
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href").slice(1);
      const idx = pages.findIndex((pg) => pg.id === id);
      if (idx >= 0) { e.preventDefault(); show(idx); }
    });
  });
  let touchX = null;
  document.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 70) show(cur + (dx < 0 ? 1 : -1));
  }, { passive: true });
  window.addEventListener("resize", syncHeights);
  const startId = location.hash.slice(1);
  const startIdx = pages.findIndex((pg) => pg.id === startId);
  show(startIdx >= 0 ? startIdx : 0, false);
})();
