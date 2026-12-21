// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {VeilLedgerRegistry} from "../contracts/bsc/VeilLedgerRegistry.sol";

/// @dev Minimal cheatcode interface — no forge-std dependency.
interface Vm {
    function envUint(string calldata name) external view returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

/// @notice Deploy VeilLedgerRegistry.
///         PRIVATE_KEY is read from the environment at run time and is
///         never stored in this repository.
///         BSC testnet: chainId 97, RPC https://bsc-testnet-dataseed.bnbchain.org
contract DeployRegistry {
    Vm internal constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);

    function run() external returns (VeilLedgerRegistry registry) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerKey);
        registry = new VeilLedgerRegistry();
        vm.stopBroadcast();
    }
}
