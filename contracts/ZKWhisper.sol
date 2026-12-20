// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IGroth16Verifier {
    function verifyProof(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[5] calldata _pubSignals
    ) external view returns (bool);
}

contract ZKWhisper is Ownable2Step, Pausable, ReentrancyGuard {
    IGroth16Verifier public immutable verifier;
    address public relayer;

    uint256 public constant ROOT_HISTORY_SIZE = 32;
    uint256 private constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    struct Org {
        bool exists;
        bool active;
        bytes32 metadataHash;
        uint256 currentRoot;
        uint256[32] roots;
        uint256 rootIndex;
        uint256 leafCount;
        uint256 epochId;
    }

    mapping(uint256 => Org) public orgs;
    mapping(bytes32 => bool) public nullifierUsed;

    event RelayerUpdated(address indexed oldRelayer, address indexed newRelayer);
    event OrgRegistered(uint256 indexed orgId, bytes32 metadataHash, uint256 initialRoot);
    event OrgActiveStatusChanged(uint256 indexed orgId, bool active);
    event OrgRootUpdated(
        uint256 indexed orgId,
        uint256 newRoot,
        uint256 newLeafCount,
        uint256 newEpochId
    );
    event ReportSubmitted(
        uint256 indexed orgId,
        uint256 indexed epochId,
        uint256 nullifierHash,
        string ipfsCid
    );

    error UnauthorizedRelayer();
    error OrgDoesNotExist();
    error OrgAlreadyExists();
    error OrgNotActive();
    error InvalidRoot();
    error DuplicateNullifier();
    error NonMonotonicLeafCount();
    error NonMonotonicEpochId();
    error ZeroAddress();
    error InvalidProof();
    error EmptyIPFSCid();
    error ReportHashMismatch();

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert UnauthorizedRelayer();
        _;
    }

    constructor(
        address _verifier,
        address _relayer,
        address _initialOwner
    ) Ownable(_initialOwner) {
        if (_verifier == address(0)) revert ZeroAddress();
        if (_relayer == address(0)) revert ZeroAddress();
        if (_initialOwner == address(0)) revert ZeroAddress();

        verifier = IGroth16Verifier(_verifier);
        relayer = _relayer;
    }

    function setRelayer(address _newRelayer) external onlyOwner {
        if (_newRelayer == address(0)) revert ZeroAddress();
        address oldRelayer = relayer;
        relayer = _newRelayer;
        emit RelayerUpdated(oldRelayer, _newRelayer);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function registerOrg(
        uint256 orgId,
        bytes32 metadataHash,
        uint256 initialRoot
    ) external onlyOwner {
        if (orgs[orgId].exists) revert OrgAlreadyExists();

        Org storage org = orgs[orgId];
        org.exists = true;
        org.active = true;
        org.metadataHash = metadataHash;
        org.currentRoot = initialRoot;
        org.roots[0] = initialRoot;
        org.rootIndex = 0;
        org.leafCount = 0;
        org.epochId = 0;

        emit OrgRegistered(orgId, metadataHash, initialRoot);
    }

    function setOrgActive(uint256 orgId, bool active) external onlyOwner {
        if (!orgs[orgId].exists) revert OrgDoesNotExist();
        orgs[orgId].active = active;
        emit OrgActiveStatusChanged(orgId, active);
    }

    function updateOrgRoot(
        uint256 orgId,
        uint256 newRoot,
        uint256 newLeafCount,
        uint256 newEpochId
    ) external onlyRelayer whenNotPaused {
        Org storage org = orgs[orgId];
        if (!org.exists) revert OrgDoesNotExist();
        if (newLeafCount < org.leafCount) revert NonMonotonicLeafCount();
        if (newEpochId < org.epochId) revert NonMonotonicEpochId();

        org.rootIndex = (org.rootIndex + 1) % ROOT_HISTORY_SIZE;
        org.roots[org.rootIndex] = newRoot;
        org.currentRoot = newRoot;
        org.leafCount = newLeafCount;
        org.epochId = newEpochId;

        emit OrgRootUpdated(orgId, newRoot, newLeafCount, newEpochId);
    }

    function submitReport(
        uint[2] calldata _pA,
        uint[2][2] calldata _pB,
        uint[2] calldata _pC,
        uint[5] calldata _pubSignals,
        string calldata ipfsCid
    ) external whenNotPaused nonReentrant {
        uint256 nullifierHash = _pubSignals[0];
        uint256 merkleRoot = _pubSignals[1];
        uint256 reportHash = _pubSignals[2];
        uint256 orgId = _pubSignals[3];
        uint256 epochId = _pubSignals[4];

        Org storage org = orgs[orgId];
        if (!org.exists) revert OrgDoesNotExist();
        if (!org.active) revert OrgNotActive();

        if (!isKnownRoot(orgId, merkleRoot)) revert InvalidRoot();

        if (bytes(ipfsCid).length == 0) revert EmptyIPFSCid();

        uint256 cidHash = uint256(keccak256(bytes(ipfsCid))) % SNARK_SCALAR_FIELD;
        if (cidHash != reportHash) revert ReportHashMismatch();

        bytes32 nullifierKey = keccak256(abi.encodePacked(orgId, epochId, nullifierHash));
        if (nullifierUsed[nullifierKey]) revert DuplicateNullifier();

        if (!verifier.verifyProof(_pA, _pB, _pC, _pubSignals)) revert InvalidProof();

        nullifierUsed[nullifierKey] = true;

        emit ReportSubmitted(orgId, epochId, nullifierHash, ipfsCid);
    }

    function isKnownRoot(uint256 orgId, uint256 root) public view returns (bool) {
        Org storage org = orgs[orgId];
        if (!org.exists) return false;

        for (uint256 i = 0; i < ROOT_HISTORY_SIZE; i++) {
            if (org.roots[i] == root) return true;
        }
        return false;
    }
}