# Track Research — why Zama FHEVM

BNB Privacy Hackathon (HackQuest), deadline 16 Jan 2027 06:59 WIB. Judging: Privacy,
Technical, Usefulness, Demo, Originality. Submission requires repo + demo + X post + video.

## Field density (context for originality)

- 77+ builders were already registered when checked on 16 Dec.
- The AnomaPay track accepts non-code / LLM-assisted entries and is the most crowded,
  with many generic private-transfer concepts.
- The Zama track requires real FHE engineering: fewer competitors, but stronger ones.
  Differentiation therefore has to come from a working FHE contract **and** an original,
  real-market use case — VeilLedger's Indonesia/SEA remote-payroll angle with selective
  disclosure for bank/KPR and tax.

## Options compared

| Track | Prize | Buildability finding | Verdict |
|---|---|---|---|
| **Zama FHEVM — Confidential Onchain Finance** | **$10k** | Official `@fhevm/solidity` package; `ZamaBscConfig` / `ZamaMultiChainConfig` include **BNB Smart Chain testnet (97)** in 0.14.9 (verified in installed package source); local mock testing possible (chainId 31337, e.g. `@fhevm/forge`); confidentiality must be essential — payroll fits exactly | ✅ **Chosen** |
| AnomaPay | $10k | SDK is public, but backend/indexer credentials come via Heliax ("contact Heliax for credentials" in the official guide) and settlement is BSC mainnet without a verified testnet path; most crowded, generic entries | ❌ Blocked + crowded |
| Privacy Pools v2 | $2.5k | v2 SDK not yet public for this use; ASP attestation gates spending (approval can take days); smaller prize | ❌ |
| Hinkal | $2.5k | SDK public, but mainnet-oriented settlement; smaller prize | ❌ |
| NEAR Intents | — | Partner JWT via portal + KYC/KYB for market makers, solver liquidity on mainnet; wrong shape for confidential payroll | ❌ |

## Sources (official docs)

- Zama FHEVM docs: https://docs.zama.ai/fhevm/ — package verified locally:
  `@fhevm/solidity@0.14.9` (`config/ZamaConfig.sol`: `ZamaBscConfig`, BSC 56 / BSC testnet 97;
  `lib/FHE.sol`: `FHE.fromExternal`, `FHE.add`, `FHE.allow/allowThis`).
- AnomaPay build guide (credentials via Heliax): https://docs.anoma.net/build-simple-app
- AnomaPay getting started: https://docs.anoma.net/getting-started
- Privacy Pools v2 ASP attestation: https://docs.privacypools.com/concepts/asp-attestation
- Hinkal transfers: https://docs.hinkal.io/reference/hinkal-mobile-sdk/ios/guides/transfers/
- Hinkal SDK overview: https://hinkal.io/docs/hinkal-sdk-go-sdk
- NEAR Intents solver quickstart (Partner JWT, KYC/KYB, liquidity): https://docs.near-intents.org/integration/market-makers/quickstart
- NEAR Intents API auth (JWT): https://docs.near-intents.org/integration/distribution-channels/1click-api/authentication

## Why VeilLedger fits the Zama track specifically

1. Confidential finance app on the Zama Protocol on **BNB Smart Chain testnet**, per track.
2. Confidentiality is essential: encrypted compensation state is the product; there is no
   plaintext mode.
3. Uses FHE for what only FHE does here: computing batch totals and accumulating
   salary+THR on ciphertexts, with per-handle ACL selective disclosure — not just hiding
   a transfer amount.
