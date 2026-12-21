// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ConfidentialPayroll (VeilLedger)
/// @notice Confidential payroll batches powered by Zama FHEVM.
/// @dev Salary amounts are stored only as FHE ciphertext handles (`euint64`).
///      Plaintext amounts never touch the chain: the employer encrypts each
///      amount client-side (relayer SDK) and submits it with an input proof.
///      Decryption rights are granted per handle through the FHEVM ACL:
///        - the employee can decrypt only their own balance,
///        - the employer can decrypt balances in batches they created,
///        - an auditor can decrypt only the TOTAL of batches explicitly granted,
///        - a bank/viewer granted by the employee can decrypt that one balance.
///      Everyone else sees that a batch exists and its public commitment root.
///      Amounts are denominated in the smallest unit of the payroll asset
///      (e.g. cents / token base units) and must fit in uint64.
///      Deploy target: BNB Smart Chain testnet (chainId 97) — the Zama
///      Protocol deployment for the BNB Privacy Hackathon Zama track.
///      ZamaMultiChainConfig routes by chainId to the same BSC-testnet
///      coprocessor config as ZamaBscConfig (both in fhevm/solidity
///      0.14.9), while also allowing local mock testing on chainId 31337
///      (e.g. with fhevm/forge). Amounts cover salary plus THR / bonus:
///      fundEmployee can be called per component and accumulates.
contract ConfidentialPayroll is ZamaMultiChainConfig {
    struct Batch {
        address employer;
        bytes32 commitmentRoot; // public commitment, mirrors the BSC registry
        uint32 employeeCount;
        bool exists;
        euint64 total; // encrypted sum of all funded amounts in this batch
    }

    mapping(bytes32 batchId => Batch) private _batches;
    mapping(bytes32 batchId => mapping(address employee => euint64)) private _balances;
    mapping(bytes32 batchId => mapping(address employee => bool)) private _funded;
    mapping(bytes32 batchId => address[]) private _employees;
    mapping(bytes32 batchId => mapping(address auditor => bool)) private _auditors;
    mapping(bytes32 batchId => address[]) private _auditorList;
    mapping(bytes32 batchId => mapping(address employee => address[])) private _incomeViewers;
    mapping(bytes32 batchId => mapping(address employee => mapping(address viewer => bool))) private _isIncomeViewer;

    event BatchCreated(bytes32 indexed batchId, address indexed employer, bytes32 commitmentRoot);
    event EmployeeFunded(bytes32 indexed batchId, address indexed employee);
    event AuditorGranted(bytes32 indexed batchId, address indexed auditor);
    event IncomeViewerGranted(bytes32 indexed batchId, address indexed employee, address indexed viewer);

    error BatchAlreadyExists(bytes32 batchId);
    error BatchNotFound(bytes32 batchId);
    error NotEmployer(bytes32 batchId, address caller);
    error ZeroAddress();
    error NotFunded(bytes32 batchId, address employee);
    error EmptyCommitment();

    modifier onlyEmployer(bytes32 batchId) {
        Batch storage batch = _batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (batch.employer != msg.sender) revert NotEmployer(batchId, msg.sender);
        _;
    }

    /// @notice Create a payroll batch. `commitmentRoot` is the public
    ///         commitment (e.g. SHA-256 / Merkle root over the payroll list)
    ///         that is mirrored in VeilLedgerRegistry on BSC.
    function createBatch(bytes32 batchId, bytes32 commitmentRoot) external {
        if (commitmentRoot == bytes32(0)) revert EmptyCommitment();
        Batch storage batch = _batches[batchId];
        if (batch.exists) revert BatchAlreadyExists(batchId);
        batch.employer = msg.sender;
        batch.commitmentRoot = commitmentRoot;
        batch.exists = true;
        emit BatchCreated(batchId, msg.sender, commitmentRoot);
    }

    /// @notice Fund one employee with an encrypted amount.
    /// @param encAmount  Client-side encrypted amount handle (externalEuint64).
    /// @param inputProof ZK input proof binding the ciphertext to this contract.
    /// @dev Repeated funding of the same employee accumulates homomorphically
    ///      with FHE.add — the contract never learns either plaintext.
    function fundEmployee(
        bytes32 batchId,
        address employee,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external onlyEmployer(batchId) {
        if (employee == address(0)) revert ZeroAddress();
        Batch storage batch = _batches[batchId];

        euint64 amount = FHE.fromExternal(encAmount, inputProof);

        euint64 current = _balances[batchId][employee];
        euint64 updated = FHE.isInitialized(current) ? FHE.add(current, amount) : amount;
        _balances[batchId][employee] = updated;

        euint64 total = batch.total;
        batch.total = FHE.isInitialized(total) ? FHE.add(total, amount) : amount;

        if (!_funded[batchId][employee]) {
            _funded[batchId][employee] = true;
            _employees[batchId].push(employee);
            batch.employeeCount += 1;
        }

        // ACL: contract keeps operating rights; employee decrypts own balance;
        // employer decrypts balances + total of their own batch.
        FHE.allowThis(updated);
        FHE.allow(updated, employee);
        FHE.allow(updated, msg.sender);
        FHE.allowThis(batch.total);
        FHE.allow(batch.total, msg.sender);
        // Handles change on every FHE.add, so re-grant the fresh handles to
        // previously approved auditors (total only) and income viewers
        // (this employee's balance only).
        address[] storage auditors = _auditorList[batchId];
        for (uint256 i = 0; i < auditors.length; ++i) {
            FHE.allow(batch.total, auditors[i]);
        }
        address[] storage viewers = _incomeViewers[batchId][employee];
        for (uint256 i = 0; i < viewers.length; ++i) {
            FHE.allow(updated, viewers[i]);
        }

        emit EmployeeFunded(batchId, employee);
    }

    /// @notice Grant an auditor decryption rights for ONE batch total only
    ///         (selective disclosure). The auditor can verify the batch
    ///         total, but individual employee balances in that batch stay
    ///         ciphertext to them: no per-employee handle is ever allowed.
    /// @dev FHEVM ACL grants are persistent for a handle; there is no revoke.
    ///      Grant deliberately, per batch. Later funding re-grants the new
    ///      total handle to recorded auditors automatically.
    function grantAuditor(bytes32 batchId, address auditor) external onlyEmployer(batchId) {
        if (auditor == address(0)) revert ZeroAddress();
        Batch storage batch = _batches[batchId];
        if (!_auditors[batchId][auditor]) {
            _auditors[batchId][auditor] = true;
            _auditorList[batchId].push(auditor);
        }
        if (FHE.isInitialized(batch.total)) {
            FHE.allow(batch.total, auditor);
        }
        emit AuditorGranted(batchId, auditor);
    }

    /// @notice One-click proof of income: an employee grants ONE viewer
    ///         (bank for a mortgage/KPR application, tax reporting, visa)
    ///         decryption rights to THEIR OWN balance in ONE batch only.
    ///         Colleagues' salaries, other batches and the batch total stay
    ///         ciphertext. This is selective disclosure initiated by the
    ///         data owner, not by the employer.
    /// @dev ACL grants are persistent for the handle; grant deliberately.
    function grantIncomeViewer(bytes32 batchId, address viewer) external {
        if (viewer == address(0)) revert ZeroAddress();
        euint64 balance = _balances[batchId][msg.sender];
        if (!FHE.isInitialized(balance)) revert NotFunded(batchId, msg.sender);
        if (!_isIncomeViewer[batchId][msg.sender][viewer]) {
            _isIncomeViewer[batchId][msg.sender][viewer] = true;
            _incomeViewers[batchId][msg.sender].push(viewer);
        }
        FHE.allow(balance, viewer);
        emit IncomeViewerGranted(batchId, msg.sender, viewer);
    }

    /// @notice Encrypted balance handle of an employee in a batch.
    ///         Only ACL-granted accounts (employee / employer / granted
    ///         auditor) can decrypt it off-chain via the relayer.
    function encryptedBalanceOf(bytes32 batchId, address employee) external view returns (euint64) {
        return _balances[batchId][employee];
    }

    /// @notice Encrypted batch total handle (employer / granted auditor only).
    function totalEncrypted(bytes32 batchId) external view returns (euint64) {
        return _batches[batchId].total;
    }

    function getBatch(bytes32 batchId)
        external
        view
        returns (address employer, bytes32 commitmentRoot, uint32 employeeCount, bool exists)
    {
        Batch storage batch = _batches[batchId];
        return (batch.employer, batch.commitmentRoot, batch.employeeCount, batch.exists);
    }

    function isAuditor(bytes32 batchId, address account) external view returns (bool) {
        return _auditors[batchId][account];
    }

    function isIncomeViewer(bytes32 batchId, address employee, address viewer) external view returns (bool) {
        return _isIncomeViewer[batchId][employee][viewer];
    }

    function employeesOf(bytes32 batchId) external view returns (address[] memory) {
        return _employees[batchId];
    }
}
