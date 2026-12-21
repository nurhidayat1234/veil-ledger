// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IConfidentialPayroll {
    function encryptedBalanceOf(bytes32 batchId, address employee) external view returns (euint64);
}

/// @title IncomePassport (VeilLedger signature feature)
/// @notice Proof of income WITHOUT revealing the amount: an employee proves
///         to a bank that their encrypted salary is at or above a threshold
///         (e.g. a mortgage/KPR requirement). The comparison runs on the
///         ciphertext with FHE.ge; the result is an encrypted boolean.
///         Only that boolean handle is ACL-granted to the bank — the bank
///         never receives decryption rights to the salary handle itself.
/// @dev Flow: employee first grants this contract income-viewer rights on
///      ConfidentialPayroll (grantIncomeViewer(batchId, passportAddress)),
///      which lets this contract compute on the balance handle. This
///      contract's code can only compare and grant the boolean; it has no
///      function that decrypts or forwards the salary amount.
contract IncomePassport is ZamaMultiChainConfig {
    IConfidentialPayroll public immutable payroll;

    mapping(bytes32 proofId => ebool) private _results;
    mapping(bytes32 proofId => bool) private _exists;

    event IncomePassportIssued(
        bytes32 indexed proofId,
        bytes32 indexed batchId,
        address indexed employee,
        address bank,
        uint64 threshold
    );

    error ZeroAddress();
    error NotFunded(bytes32 batchId, address employee);
    error ProofNotFound(bytes32 proofId);

    constructor(address payroll_) {
        if (payroll_ == address(0)) revert ZeroAddress();
        payroll = IConfidentialPayroll(payroll_);
    }

    /// @notice Employee issues a threshold proof to one bank. Only the
    ///         employee themselves can issue a proof about their own salary.
    /// @return proofId Deterministic id for this (batch, employee, bank,
    ///         threshold) proof; read the encrypted result with resultOf.
    function requestIncomePassport(bytes32 batchId, uint64 threshold, address bank)
        external
        returns (bytes32 proofId)
    {
        if (bank == address(0)) revert ZeroAddress();
        euint64 salary = payroll.encryptedBalanceOf(batchId, msg.sender);
        if (!FHE.isInitialized(salary)) revert NotFunded(batchId, msg.sender);

        // The signature computation: salary >= threshold, on ciphertext.
        ebool passes = FHE.ge(salary, threshold);

        proofId = keccak256(abi.encode(batchId, msg.sender, bank, threshold));
        _results[proofId] = passes;
        _exists[proofId] = true;

        FHE.allowThis(passes);
        FHE.allow(passes, bank); // bank may decrypt ONLY the boolean
        FHE.allow(passes, msg.sender); // employee may check their own proof

        emit IncomePassportIssued(proofId, batchId, msg.sender, bank, threshold);
    }

    /// @notice Encrypted PASS/FAIL handle. Only the bank it was issued to
    ///         (and the employee) can decrypt it via the relayer.
    function resultOf(bytes32 proofId) external view returns (ebool) {
        if (!_exists[proofId]) revert ProofNotFound(proofId);
        return _results[proofId];
    }

    function proofIdFor(bytes32 batchId, address employee, address bank, uint64 threshold)
        external
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(batchId, employee, bank, threshold));
    }
}
