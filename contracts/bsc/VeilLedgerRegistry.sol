// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title VeilLedgerRegistry (BSC companion contract)
/// @notice Public commitment registry for VeilLedger payroll batches.
/// @dev This contract intentionally stores NO amounts, NO employee addresses
///      and NO plaintext payroll data. It anchors, on BNB Smart Chain:
///        - that a payroll batch exists (batchId),
///        - a cryptographic commitment to its contents (commitmentRoot),
///        - how many employees it covers (employeeCount),
///        - which claims have been settled (claimHash, anti double-claim).
///      The encrypted amounts themselves live in ConfidentialPayroll
///      (Zama FHEVM). Anyone can verify a batch was committed before claims
///      were marked, without learning what anyone was paid.
contract VeilLedgerRegistry {
    struct Batch {
        address employer;
        bytes32 commitmentRoot;
        uint32 employeeCount;
        uint32 claimedCount;
        uint64 registeredAt;
        bool exists;
    }

    address public immutable owner;

    mapping(bytes32 batchId => Batch) private _batches;
    mapping(bytes32 claimHash => bool) private _claimed;

    event BatchRegistered(
        bytes32 indexed batchId, address indexed employer, bytes32 commitmentRoot, uint32 employeeCount
    );
    event ClaimMarked(bytes32 indexed batchId, bytes32 indexed claimHash, uint32 claimedCount);

    error BatchAlreadyExists(bytes32 batchId);
    error BatchNotFound(bytes32 batchId);
    error NotEmployer(bytes32 batchId, address caller);
    error EmptyCommitment();
    error EmptyClaimHash();
    error ZeroEmployeeCount();
    error ClaimAlreadyMarked(bytes32 claimHash);
    error ClaimsExceedEmployeeCount(bytes32 batchId);

    constructor() {
        owner = msg.sender;
    }

    /// @notice Register a payroll batch commitment. The caller becomes the
    ///         batch employer; only they (or the registry owner) can mark
    ///         claims against it.
    function registerBatch(bytes32 batchId, bytes32 commitmentRoot, uint32 employeeCount) external {
        if (commitmentRoot == bytes32(0)) revert EmptyCommitment();
        if (employeeCount == 0) revert ZeroEmployeeCount();
        Batch storage batch = _batches[batchId];
        if (batch.exists) revert BatchAlreadyExists(batchId);

        batch.employer = msg.sender;
        batch.commitmentRoot = commitmentRoot;
        batch.employeeCount = employeeCount;
        batch.registeredAt = uint64(block.timestamp);
        batch.exists = true;

        emit BatchRegistered(batchId, msg.sender, commitmentRoot, employeeCount);
    }

    /// @notice Mark one claim as settled. `claimHash` is a hash of the claim
    ///         (e.g. keccak256(batchId, employee, nonce)) computed off-chain;
    ///         it reveals neither the employee nor the amount. Each claimHash
    ///         can be marked exactly once, across all batches.
    function markClaimed(bytes32 batchId, bytes32 claimHash) external {
        Batch storage batch = _batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (msg.sender != batch.employer && msg.sender != owner) {
            revert NotEmployer(batchId, msg.sender);
        }
        if (claimHash == bytes32(0)) revert EmptyClaimHash();
        if (_claimed[claimHash]) revert ClaimAlreadyMarked(claimHash);
        if (batch.claimedCount >= batch.employeeCount) {
            revert ClaimsExceedEmployeeCount(batchId);
        }

        _claimed[claimHash] = true;
        batch.claimedCount += 1;

        emit ClaimMarked(batchId, claimHash, batch.claimedCount);
    }

    function getBatch(bytes32 batchId)
        external
        view
        returns (
            address employer,
            bytes32 commitmentRoot,
            uint32 employeeCount,
            uint32 claimedCount,
            uint64 registeredAt,
            bool exists
        )
    {
        Batch storage batch = _batches[batchId];
        return (
            batch.employer,
            batch.commitmentRoot,
            batch.employeeCount,
            batch.claimedCount,
            batch.registeredAt,
            batch.exists
        );
    }

    function isClaimed(bytes32 claimHash) external view returns (bool) {
        return _claimed[claimHash];
    }
}
