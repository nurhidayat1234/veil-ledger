#!/usr/bin/env bash
# Deploy VeilLedgerRegistry to BSC testnet (chainId 97).
# Usage:
#   export PRIVATE_KEY=0x...        # deployer key, testnet only, never commit it
#   ./script/deploy-bsc-testnet.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${PRIVATE_KEY:?Set PRIVATE_KEY in your environment first (testnet deployer key)}"
RPC_URL="${BSC_TESTNET_RPC:-https://bsc-testnet-dataseed.bnbchain.org}"

forge script script/DeployRegistry.s.sol:DeployRegistry \
  --rpc-url "$RPC_URL" \
  --chain-id 97 \
  --broadcast \
  -vvv
