// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {VeilLedgerRegistry} from "../contracts/bsc/VeilLedgerRegistry.sol";

/// @dev Minimal cheatcode interface — avoids a forge-std dependency so the
///      test suite runs with a bare Foundry install.
interface Vm {
    function prank(address msgSender) external;
    function expectRevert(bytes calldata revertData) external;
    function expectEmit(bool checkTopic1, bool checkTopic2, bool checkTopic3, bool checkData, address emitter)
        external;
}

contract VeilLedgerRegistryTest {
    Vm internal constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);

    VeilLedgerRegistry internal registry;

    address internal employer = address(0xE001);
    address internal stranger = address(0xBEEF);
    bytes32 internal batchId = keccak256("veil-2027-01-payroll");
    bytes32 internal root = keccak256("commitment-root");
    bytes32 internal claim1 = keccak256("claim-1");
    bytes32 internal claim2 = keccak256("claim-2");

    event BatchRegistered(
        bytes32 indexed batchId, address indexed employer, bytes32 commitmentRoot, uint32 employeeCount
    );
    event ClaimMarked(bytes32 indexed batchId, bytes32 indexed claimHash, uint32 claimedCount);

    function setUp() public {
        registry = new VeilLedgerRegistry();
    }

    // --- helpers -----------------------------------------------------------
    function _register() internal {
        vm.prank(employer);
        registry.registerBatch(batchId, root, 2);
    }

    function assertEq(uint256 a, uint256 b, string memory what) internal pure {
        require(a == b, what);
    }

    function assertTrue(bool v, string memory what) internal pure {
        require(v, what);
    }

    // --- registerBatch -----------------------------------------------------
    function testRegisterBatchStoresCommitmentOnly() public {
        vm.expectEmit(true, true, false, true, address(registry));
        emit BatchRegistered(batchId, employer, root, 2);
        _register();

        (address emp, bytes32 r, uint32 count, uint32 claimed, , bool exists) = registry.getBatch(batchId);
        require(emp == employer, "employer");
        require(r == root, "root");
        assertEq(count, 2, "employeeCount");
        assertEq(claimed, 0, "claimedCount");
        assertTrue(exists, "exists");
    }

    function testRegisterDuplicateReverts() public {
        _register();
        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.BatchAlreadyExists.selector, batchId));
        vm.prank(employer);
        registry.registerBatch(batchId, root, 2);
    }

    function testRegisterEmptyCommitmentReverts() public {
        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.EmptyCommitment.selector));
        registry.registerBatch(batchId, bytes32(0), 2);
    }

    function testRegisterZeroEmployeeCountReverts() public {
        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.ZeroEmployeeCount.selector));
        registry.registerBatch(batchId, root, 0);
    }

    function testUnknownBatchReadsAsNotExisting() public view {
        (, , , , , bool exists) = registry.getBatch(keccak256("nope"));
        require(!exists, "unknown batch must not exist");
        require(!registry.isClaimed(claim1), "unknown claim must not be claimed");
    }

    // --- markClaimed -------------------------------------------------------
    function testMarkClaimedHappyPath() public {
        _register();
        vm.expectEmit(true, true, false, true, address(registry));
        emit ClaimMarked(batchId, claim1, 1);
        vm.prank(employer);
        registry.markClaimed(batchId, claim1);

        assertTrue(registry.isClaimed(claim1), "claim1 marked");
        (, , , uint32 claimed, , ) = registry.getBatch(batchId);
        assertEq(claimed, 1, "claimedCount = 1");
    }

    function testDoubleClaimReverts() public {
        _register();
        vm.prank(employer);
        registry.markClaimed(batchId, claim1);

        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.ClaimAlreadyMarked.selector, claim1));
        vm.prank(employer);
        registry.markClaimed(batchId, claim1);
    }

    function testClaimHashCannotBeReusedAcrossBatches() public {
        _register();
        bytes32 otherBatch = keccak256("veil-2027-02-payroll");
        vm.prank(employer);
        registry.registerBatch(otherBatch, root, 5);
        vm.prank(employer);
        registry.markClaimed(batchId, claim1);

        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.ClaimAlreadyMarked.selector, claim1));
        vm.prank(employer);
        registry.markClaimed(otherBatch, claim1);
    }

    function testStrangerCannotMarkClaim() public {
        _register();
        vm.expectRevert(
            abi.encodeWithSelector(VeilLedgerRegistry.NotEmployer.selector, batchId, stranger)
        );
        vm.prank(stranger);
        registry.markClaimed(batchId, claim1);
    }

    function testOwnerCanMarkClaim() public {
        _register();
        // test contract deployed the registry, so it is the owner
        registry.markClaimed(batchId, claim1);
        assertTrue(registry.isClaimed(claim1), "owner claim marked");
    }

    function testMarkClaimUnknownBatchReverts() public {
        bytes32 unknown = keccak256("unknown");
        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.BatchNotFound.selector, unknown));
        registry.markClaimed(unknown, claim1);
    }

    function testMarkEmptyClaimHashReverts() public {
        _register();
        vm.expectRevert(abi.encodeWithSelector(VeilLedgerRegistry.EmptyClaimHash.selector));
        vm.prank(employer);
        registry.markClaimed(batchId, bytes32(0));
    }

    function testClaimsCannotExceedEmployeeCount() public {
        _register(); // employeeCount = 2
        vm.prank(employer);
        registry.markClaimed(batchId, claim1);
        vm.prank(employer);
        registry.markClaimed(batchId, claim2);

        bytes32 claim3 = keccak256("claim-3");
        vm.expectRevert(
            abi.encodeWithSelector(VeilLedgerRegistry.ClaimsExceedEmployeeCount.selector, batchId)
        );
        vm.prank(employer);
        registry.markClaimed(batchId, claim3);
    }
}
