import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;
import { ZKWhisper, MockVerifier } from "../../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("ZKWhisper", function () {
  let zkWhisper: ZKWhisper;
  let mockVerifier: MockVerifier;
  let owner: HardhatEthersSigner;
  let relayer: HardhatEthersSigner;
  let user: HardhatEthersSigner;
  let newRelayer: HardhatEthersSigner;

  const MOCK_PROOF_A: [bigint, bigint] = [1n, 2n];
  const MOCK_PROOF_B: [[bigint, bigint], [bigint, bigint]] = [
    [3n, 4n],
    [5n, 6n],
  ];
  const MOCK_PROOF_C: [bigint, bigint] = [7n, 8n];
  const SNARK_SCALAR_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;

  beforeEach(async function () {
    [owner, relayer, user, newRelayer] = await ethers.getSigners();

    const MockVerifierFactory = await ethers.getContractFactory("MockVerifier");
    mockVerifier = await MockVerifierFactory.deploy();
    await mockVerifier.waitForDeployment();

    const ZKWhisperFactory = await ethers.getContractFactory("ZKWhisper");
    zkWhisper = await ZKWhisperFactory.deploy(
      await mockVerifier.getAddress(),
      relayer.address,
      owner.address
    );
    await zkWhisper.waitForDeployment();
  });

  describe("Deployment", function () {
    it("should set the correct verifier address", async function () {
      expect(await zkWhisper.verifier()).to.equal(await mockVerifier.getAddress());
    });

    it("should set the correct relayer", async function () {
      expect(await zkWhisper.relayer()).to.equal(relayer.address);
    });

    it("should set the correct owner", async function () {
      expect(await zkWhisper.owner()).to.equal(owner.address);
    });

    it("should revert if verifier is zero address", async function () {
      const ZKWhisperFactory = await ethers.getContractFactory("ZKWhisper");
      await expect(
        ZKWhisperFactory.deploy(ethers.ZeroAddress, relayer.address, owner.address)
      ).to.be.revertedWithCustomError(zkWhisper, "ZeroAddress");
    });

    it("should revert if relayer is zero address", async function () {
      const ZKWhisperFactory = await ethers.getContractFactory("ZKWhisper");
      await expect(
        ZKWhisperFactory.deploy(
          await mockVerifier.getAddress(),
          ethers.ZeroAddress,
          owner.address
        )
      ).to.be.revertedWithCustomError(zkWhisper, "ZeroAddress");
    });

    it("should revert if owner is zero address", async function () {
      const ZKWhisperFactory = await ethers.getContractFactory("ZKWhisper");
      await expect(
        ZKWhisperFactory.deploy(
          await mockVerifier.getAddress(),
          relayer.address,
          ethers.ZeroAddress
        )
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableInvalidOwner");
    });
  });

  describe("setRelayer", function () {
    it("should allow owner to set new relayer", async function () {
      await expect(zkWhisper.connect(owner).setRelayer(newRelayer.address))
        .to.emit(zkWhisper, "RelayerUpdated")
        .withArgs(relayer.address, newRelayer.address);

      expect(await zkWhisper.relayer()).to.equal(newRelayer.address);
    });

    it("should revert if non-owner tries to set relayer", async function () {
      await expect(
        zkWhisper.connect(user).setRelayer(newRelayer.address)
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });

    it("should revert if new relayer is zero address", async function () {
      await expect(
        zkWhisper.connect(owner).setRelayer(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(zkWhisper, "ZeroAddress");
    });
  });

  describe("pause and unpause", function () {
    it("should allow owner to pause", async function () {
      await zkWhisper.connect(owner).pause();
      expect(await zkWhisper.paused()).to.equal(true);
    });

    it("should allow owner to unpause", async function () {
      await zkWhisper.connect(owner).pause();
      await zkWhisper.connect(owner).unpause();
      expect(await zkWhisper.paused()).to.equal(false);
    });

    it("should revert if non-owner tries to pause", async function () {
      await expect(
        zkWhisper.connect(user).pause()
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });

    it("should revert if non-owner tries to unpause", async function () {
      await zkWhisper.connect(owner).pause();
      await expect(
        zkWhisper.connect(user).unpause()
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });
  });

  describe("registerOrg", function () {
    const orgId = 1n;
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes("metadata"));
    const initialRoot = 123456n;

    it("should allow owner to register a new org", async function () {
      await expect(zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot))
        .to.emit(zkWhisper, "OrgRegistered")
        .withArgs(orgId, metadataHash, initialRoot);

      const org = await zkWhisper.orgs(orgId);
      expect(org.exists).to.equal(true);
      expect(org.active).to.equal(true);
      expect(org.metadataHash).to.equal(metadataHash);
      expect(org.currentRoot).to.equal(initialRoot);
      expect(org.leafCount).to.equal(0n);
      expect(org.epochId).to.equal(0n);
    });

    it("should revert if org already exists", async function () {
      await zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot);
      await expect(
        zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot)
      ).to.be.revertedWithCustomError(zkWhisper, "OrgAlreadyExists");
    });

    it("should revert if non-owner tries to register org", async function () {
      await expect(
        zkWhisper.connect(user).registerOrg(orgId, metadataHash, initialRoot)
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });
  });

  describe("setOrgActive", function () {
    const orgId = 1n;
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes("metadata"));
    const initialRoot = 123456n;

    beforeEach(async function () {
      await zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot);
    });

    it("should allow owner to deactivate org", async function () {
      await expect(zkWhisper.connect(owner).setOrgActive(orgId, false))
        .to.emit(zkWhisper, "OrgActiveStatusChanged")
        .withArgs(orgId, false);

      const org = await zkWhisper.orgs(orgId);
      expect(org.active).to.equal(false);
    });

    it("should allow owner to reactivate org", async function () {
      await zkWhisper.connect(owner).setOrgActive(orgId, false);
      await zkWhisper.connect(owner).setOrgActive(orgId, true);

      const org = await zkWhisper.orgs(orgId);
      expect(org.active).to.equal(true);
    });

    it("should revert if org does not exist", async function () {
      await expect(
        zkWhisper.connect(owner).setOrgActive(999n, false)
      ).to.be.revertedWithCustomError(zkWhisper, "OrgDoesNotExist");
    });

    it("should revert if non-owner tries to set org active status", async function () {
      await expect(
        zkWhisper.connect(user).setOrgActive(orgId, false)
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });
  });

  describe("Ownable2Step ownership transfer", function () {
    it("should allow two-step ownership transfer", async function () {
      await zkWhisper.connect(owner).transferOwnership(user.address);
      expect(await zkWhisper.owner()).to.equal(owner.address);
      expect(await zkWhisper.pendingOwner()).to.equal(user.address);

      await zkWhisper.connect(user).acceptOwnership();
      expect(await zkWhisper.owner()).to.equal(user.address);
      expect(await zkWhisper.pendingOwner()).to.equal(ethers.ZeroAddress);
    });

    it("should revert if non-pending-owner tries to accept ownership", async function () {
      await zkWhisper.connect(owner).transferOwnership(user.address);
      await expect(
        zkWhisper.connect(newRelayer).acceptOwnership()
      ).to.be.revertedWithCustomError(zkWhisper, "OwnableUnauthorizedAccount");
    });
  });

  describe("updateOrgRoot", function () {
    const orgId = 1n;
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes("metadata"));
    const initialRoot = 100n;

    beforeEach(async function () {
      await zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot);
    });

    it("should allow relayer to update org root", async function () {
      const newRoot = 200n;
      const newLeafCount = 10n;
      const newEpochId = 1n;

      await expect(
        zkWhisper.connect(relayer).updateOrgRoot(orgId, newRoot, newLeafCount, newEpochId)
      )
        .to.emit(zkWhisper, "OrgRootUpdated")
        .withArgs(orgId, newRoot, newLeafCount, newEpochId);

      const org = await zkWhisper.orgs(orgId);
      expect(org.currentRoot).to.equal(newRoot);
      expect(org.leafCount).to.equal(newLeafCount);
      expect(org.epochId).to.equal(newEpochId);
    });

    it("should revert if non-relayer tries to update root", async function () {
      await expect(
        zkWhisper.connect(user).updateOrgRoot(orgId, 200n, 10n, 1n)
      ).to.be.revertedWithCustomError(zkWhisper, "UnauthorizedRelayer");
    });

    it("should revert if org does not exist", async function () {
      await expect(
        zkWhisper.connect(relayer).updateOrgRoot(999n, 200n, 10n, 1n)
      ).to.be.revertedWithCustomError(zkWhisper, "OrgDoesNotExist");
    });

    it("should revert if new leaf count is less than current", async function () {
      await zkWhisper.connect(relayer).updateOrgRoot(orgId, 200n, 10n, 1n);
      await expect(
        zkWhisper.connect(relayer).updateOrgRoot(orgId, 300n, 5n, 2n)
      ).to.be.revertedWithCustomError(zkWhisper, "NonMonotonicLeafCount");
    });

    it("should revert if new epoch id is less than current", async function () {
      await zkWhisper.connect(relayer).updateOrgRoot(orgId, 200n, 10n, 5n);
      await expect(
        zkWhisper.connect(relayer).updateOrgRoot(orgId, 300n, 15n, 3n)
      ).to.be.revertedWithCustomError(zkWhisper, "NonMonotonicEpochId");
    });

    it("should allow equal leaf count and epoch id", async function () {
      await zkWhisper.connect(relayer).updateOrgRoot(orgId, 200n, 10n, 1n);
      await zkWhisper.connect(relayer).updateOrgRoot(orgId, 300n, 10n, 1n);

      const org = await zkWhisper.orgs(orgId);
      expect(org.currentRoot).to.equal(300n);
    });

    it("should revert when paused", async function () {
      await zkWhisper.connect(owner).pause();
      await expect(
        zkWhisper.connect(relayer).updateOrgRoot(orgId, 200n, 10n, 1n)
      ).to.be.revertedWithCustomError(zkWhisper, "EnforcedPause");
    });
  });

  describe("Root ring buffer (32-slot history)", function () {
    const orgId = 1n;
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes("metadata"));
    const initialRoot = 100n;

    beforeEach(async function () {
      await zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot);
    });

    it("should track last 32 roots", async function () {
      expect(await zkWhisper.isKnownRoot(orgId, initialRoot)).to.equal(true);

      for (let i = 1; i <= 31; i++) {
        await zkWhisper.connect(relayer).updateOrgRoot(orgId, 100n + BigInt(i), 0n, 0n);
        expect(await zkWhisper.isKnownRoot(orgId, 100n + BigInt(i))).to.equal(true);
      }

      expect(await zkWhisper.isKnownRoot(orgId, initialRoot)).to.equal(true);
    });

    it("should evict oldest root after 32 updates", async function () {
      for (let i = 1; i <= 32; i++) {
        await zkWhisper.connect(relayer).updateOrgRoot(orgId, 100n + BigInt(i), 0n, 0n);
      }

      expect(await zkWhisper.isKnownRoot(orgId, initialRoot)).to.equal(false);
      expect(await zkWhisper.isKnownRoot(orgId, 132n)).to.equal(true);
    });

    it("should return false for unknown root", async function () {
      expect(await zkWhisper.isKnownRoot(orgId, 999999n)).to.equal(false);
    });

    it("should return false for non-existent org", async function () {
      expect(await zkWhisper.isKnownRoot(999n, initialRoot)).to.equal(false);
    });
  });

  describe("submitReport", function () {
    const orgId = 1n;
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes("metadata"));
    const initialRoot = 123456n;
    const nullifierHash = 11111n;
    const epochId = 0n;
    const ipfsCid = "QmTest123";

    let reportHash: bigint;
    let pubSignals: [bigint, bigint, bigint, bigint, bigint];

    beforeEach(async function () {
      await zkWhisper.connect(owner).registerOrg(orgId, metadataHash, initialRoot);
      reportHash = BigInt(ethers.keccak256(ethers.toUtf8Bytes(ipfsCid))) % SNARK_SCALAR_FIELD;
      pubSignals = [nullifierHash, initialRoot, reportHash, orgId, epochId];
    });

    it("should allow valid report submission", async function () {
      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ipfsCid
        )
      )
        .to.emit(zkWhisper, "ReportSubmitted")
        .withArgs(orgId, epochId, nullifierHash, ipfsCid);
    });

    it("should mark nullifier as used after submission", async function () {
      await zkWhisper.connect(user).submitReport(
        MOCK_PROOF_A,
        MOCK_PROOF_B,
        MOCK_PROOF_C,
        pubSignals,
        ipfsCid
      );

      const nullifierKey = ethers.keccak256(
        ethers.solidityPacked(["uint256", "uint256", "uint256"], [orgId, epochId, nullifierHash])
      );
      expect(await zkWhisper.nullifierUsed(nullifierKey)).to.equal(true);
    });

    it("should revert on duplicate nullifier", async function () {
      await zkWhisper.connect(user).submitReport(
        MOCK_PROOF_A,
        MOCK_PROOF_B,
        MOCK_PROOF_C,
        pubSignals,
        ipfsCid
      );

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "DuplicateNullifier");
    });

    it("should revert if org does not exist", async function () {
      const badPubSignals: [bigint, bigint, bigint, bigint, bigint] = [
        nullifierHash,
        initialRoot,
        reportHash,
        999n,
        epochId,
      ];

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          badPubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "OrgDoesNotExist");
    });

    it("should revert if org is inactive", async function () {
      await zkWhisper.connect(owner).setOrgActive(orgId, false);

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "OrgNotActive");
    });

    it("should revert if merkle root is unknown", async function () {
      const badPubSignals: [bigint, bigint, bigint, bigint, bigint] = [
        nullifierHash,
        999999n,
        reportHash,
        orgId,
        epochId,
      ];

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          badPubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "InvalidRoot");
    });

    it("should revert if IPFS CID is empty", async function () {
      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ""
        )
      ).to.be.revertedWithCustomError(zkWhisper, "EmptyIPFSCid");
    });

    it("should revert if report hash does not match CID", async function () {
      const badPubSignals: [bigint, bigint, bigint, bigint, bigint] = [
        nullifierHash,
        initialRoot,
        99999n,
        orgId,
        epochId,
      ];

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          badPubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "ReportHashMismatch");
    });

    it("should revert if proof verification fails", async function () {
      await mockVerifier.setShouldSucceed(false);

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "InvalidProof");
    });

    it("should revert when paused", async function () {
      await zkWhisper.connect(owner).pause();

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          pubSignals,
          ipfsCid
        )
      ).to.be.revertedWithCustomError(zkWhisper, "EnforcedPause");
    });

    it("should work with different nullifiers for same user", async function () {
      await zkWhisper.connect(user).submitReport(
        MOCK_PROOF_A,
        MOCK_PROOF_B,
        MOCK_PROOF_C,
        pubSignals,
        ipfsCid
      );

      const newNullifierHash = 22222n;
      const newIpfsCid = "QmTest456";
      const newReportHash = BigInt(ethers.keccak256(ethers.toUtf8Bytes(newIpfsCid))) % SNARK_SCALAR_FIELD;
      const newPubSignals: [bigint, bigint, bigint, bigint, bigint] = [
        newNullifierHash,
        initialRoot,
        newReportHash,
        orgId,
        epochId,
      ];

      await expect(
        zkWhisper.connect(user).submitReport(
          MOCK_PROOF_A,
          MOCK_PROOF_B,
          MOCK_PROOF_C,
          newPubSignals,
          newIpfsCid
        )
      )
        .to.emit(zkWhisper, "ReportSubmitted")
        .withArgs(orgId, epochId, newNullifierHash, newIpfsCid);
    });
  });
});