# Submission Checklist — BNB Privacy Hackathon (HackQuest)

Deadline: **16 Jan 2027, 06:59 WIB**. Do not submit/post anything without the owner's word.

## Required links (fill in as they go live)

- [ ] GitHub repo URL: `____________________` (this repo, pushed)
- [ ] Live demo URL: `____________________` (static `frontend/`, any static host)
- [ ] X post URL: `____________________` (draft below — post only on owner's word)
- [ ] Demo video URL: `____________________` (outline below, ~2 minutes)
- [x] Deployed `ConfidentialPayroll` (BSC testnet 97): `0x1963A14Bf10d9A869c9622d3944adf3F06f8752A` (tx `0xd3a668aa54da48bc660244c2644be451ec6d9b88de7d73609d130ba619ed90d4`, 21 Dec 2026)
- [x] Deployed `VeilLedgerRegistry` (BSC testnet 97): `0x2151aa33a663315b08A1Ca9f4e1d5b276dcf11AC` (tx `0x3c749e483b2c9108bffcd74921565e881031ce0916b05878301ca4fe3ae8b853`, 21 Dec 2026)
- [ ] Track selected on HackQuest: Zama — Confidential Onchain Finance

## Pre-submission gates

- [ ] `forge test` green (13/13) and `npm run compile:fhevm` green on a clean clone
- [x] Contracts deployed to BSC testnet; addresses added to README (demo footer still pending)
- [ ] Relayer SDK wired: real encrypt → fund → employee decrypt → income-proof grant
- [ ] Demo tested on mobile viewport; no console errors
- [ ] README "real vs simulated" table updated to match final state (stay honest)
- [ ] No keys/secrets in repo (`git grep -i private_key` only hits env-var names)

## Demo video outline (~2 minutes)

1. **0:00 Hook (10s)** — "Your salary is on a public blockchain. Everyone can read it."
   Show a plain transfer amount; cut to VeilLedger `••••••`.
2. **0:10 Scenario (15s)** — Tim Remote Jakarta × Klien Singapura: December payroll + THR.
3. **0:25 Public + Coworker (20s)** — batch exists, commitment visible, every amount hidden.
   "Not even your teammate can peek."
4. **0:45 Employee (20s)** — decrypt own salary+THR only; claim; registry records a hash.
5. **1:05 Bank/Auditor (25s)** — one-click proof of income for KPR/tax (one person only);
   then employer grants auditor one batch. "Disclose selectively, never everything."
6. **1:30 Technical proof (20s)** — `ConfidentialPayroll.sol` FHE.add/ACL, forge tests 13/13,
   BSC testnet addresses.
7. **1:50 Close (10s)** — "Hide by default. Disclose selectively. Verify publicly."

## X post draft (do not post without owner's word)

> Your salary shouldn't be public just because you're paid on-chain. 🇮🇩
>
> VeilLedger: confidential payroll for Indonesian remote teams paid by foreign clients —
> salary + THR encrypted with @zama FHEVM on BNB Chain, coworkers/public see ••••••,
> one-click proof of income for bank/KPR & tax without exposing your history.
>
> Built for the BNB Privacy Hackathon. Demo 👇
> [demo link] [repo link]

## Notes

- Judging criteria to mirror in the HackQuest description: Privacy / Technical /
  Usefulness / Demo / Originality — lead with the SEA payroll problem and selective
  disclosure, not generic "private transfers".
- Keep every claim honest: label simulated parts until relayer wiring lands.

## GitHub + Vercel status (21 Dec 2026)
- Repo target: `nurhidayat1234/veil-ledger` (public). Push package prepared: 18 text files, 73 KB, secret-scanned clean (only `PRIVATE_KEY=0x...` placeholders and public tx hashes); `.secrets/`, `node_modules/`, `out/`, `cache/`, `broadcast/`, `artifacts/` excluded; PNG screenshots excluded from snapshot push (binary).
- Blocker: Muse GitHub App cannot create repositories (`403 Resource not accessible by integration`). Once the empty public repo `veil-ledger` exists and is selected for the Muse GitHub App, push with the prepared manifest, then record the repo URL here and in README.
- `vercel.json` added at repo root: rewrites `/`, `/style.css`, `/app.js` to `frontend/` so Vercel import works with default root directory, no build command. Local demo verified HTTP 200.
- Blocker: Vercel connector not connected yet. After connecting Vercel and importing the GitHub repo (framework preset: Other, root directory: repo root), record the production `*.vercel.app` URL here and in README.
