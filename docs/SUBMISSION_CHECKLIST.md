# Submission Checklist — BNB Privacy Hackathon (HackQuest)

Deadline: **16 Jan 2027, 06:59 WIB**. Do not submit/post anything without the owner's word.

## Required links (fill in as they go live)

- [x] GitHub repo URL: https://github.com/nurhidayat1234/veil-ledger (public, pushed 21 Dec 2026)
- [x] Live demo URL: https://veil-ledger-pi.vercel.app (Vercel Hobby, verified opens 21 Dec 2026)
- [ ] X post URL: `____________________` (draft below — post only on owner's word)
- [ ] Demo video URL: `____________________` (outline below, ~2 minutes)
- [x] Deployed `ConfidentialPayroll` (BSC testnet 97): current `0xcef221e992361822b6c1457ecbe8bc5fb449a296` (deploy tx `0x01121f4be7f428c874552c7aafc22836831ef2e69f614e91a11157db58236deb`, auditor total-only); first version `0x1963A14Bf10d9A869c9622d3944adf3F06f8752A` (tx `0xd3a668aa54da48bc660244c2644be451ec6d9b88de7d73609d130ba619ed90d4`, 21 Dec 2026)
- [x] Deployed `VeilLedgerRegistry` (BSC testnet 97): `0x2151aa33a663315b08A1Ca9f4e1d5b276dcf11AC` (tx `0x3c749e483b2c9108bffcd74921565e881031ce0916b05878301ca4fe3ae8b853`, 21 Dec 2026)
- [ ] Track selected on HackQuest: Zama — Confidential Onchain Finance

## Pre-submission gates

- [ ] `forge test` green (13/13) and `npm run compile:fhevm` green on a clean clone
- [x] Contracts deployed to BSC testnet; addresses added to README (demo footer still pending)
- [x] Income Passport signature feature: `IncomePassport.sol` deployed BSC testnet `0xc9c0495104c3c8b1b4a398fcd64cc3ec72e0a1ab`; threshold 10,000,000 vs salary 12,500,000 → bank decrypted boolean **true**, amount never granted (docs/ZAMA_E2E_PROOF.md)
- [x] Relayer SDK wired: real encrypt → fund → user-decrypt proven on BSC testnet 21 Dec 2026 (docs/ZAMA_E2E_PROOF.md); browser encrypt/fund/decrypt buttons live in demo (wallet + tBNB needed); multi-employee batch, proof-of-income grant and auditor total-only proven 21 Dec 2026 (scripts/zama-features-134.mjs)
- [ ] Demo tested on mobile viewport; no console errors
- [ ] README "real vs simulated" table updated to match final state (stay honest)
- [ ] No keys/secrets in repo (`git grep -i private_key` only hits env-var names)

## Demo video outline (~2 minutes)

1. **0:00 Hook (10s)** — "Your salary is on a public blockchain. Everyone can read it."
   Show a plain transfer amount; cut to VeilLedger `••••••`.
2. **0:10 Scenario (15s)** — Jakarta Remote Team × Singapore Client: December payroll + THR.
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
- Repo public: https://github.com/nurhidayat1234/veil-ledger (created in owner Chrome, added to Muse GitHub App installation, 17 files pushed, commit f77822c).
- Demo live: https://veil-ledger-pi.vercel.app (Vercel Hobby team winkey-s-projects, preset Other, root ./, vercel.json rewrites to frontend/; verified opens showing VeilLedger).
