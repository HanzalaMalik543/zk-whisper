import hre from "hardhat";
const { ethers } = hre;
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const networkName = network.name === "unknown" ? "localhost" : network.name;

  process.stdout.write(`Deploying ZKWhisper to network: ${networkName}\n`);
  process.stdout.write(`Deployer address: ${deployer.address}\n\n`);

  process.stdout.write("Deploying Groth16Verifier...\n");
  const Groth16VerifierFactory = await ethers.getContractFactory("Groth16Verifier");
  const verifier = await Groth16VerifierFactory.deploy();
  await verifier.waitForDeployment();
  const verifierAddress = await verifier.getAddress();
  process.stdout.write(`  ✓ Groth16Verifier deployed to: ${verifierAddress}\n`);

  const relayerAddress = deployer.address;
  const ownerAddress = deployer.address;

  process.stdout.write("\nDeploying ZKWhisper...\n");
  const ZKWhisperFactory = await ethers.getContractFactory("ZKWhisper");
  const zkWhisper = await ZKWhisperFactory.deploy(
    verifierAddress,
    relayerAddress,
    ownerAddress
  );
  await zkWhisper.waitForDeployment();
  const zkWhisperAddress = await zkWhisper.getAddress();
  process.stdout.write(`  ✓ ZKWhisper deployed to: ${zkWhisperAddress}\n`);

  const deploymentInfo = {
    network: networkName,
    chainId: Number(network.chainId),
    deployer: deployer.address,
    contracts: {
      Groth16Verifier: verifierAddress,
      ZKWhisper: zkWhisperAddress,
    },
    config: {
      relayer: relayerAddress,
      owner: ownerAddress,
    },
    timestamp: new Date().toISOString(),
  };

  mkdirSync("deployments", { recursive: true });
  const deploymentPath = join("deployments", `.json`);
  writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));

  process.stdout.write(`\n✓ Deployment info saved to: ${deploymentPath}\n`);
  process.stdout.write("\nDeployment complete!\n");
}

main().catch((error) => {
  process.stderr.write(`Error: ${error.message}\n`);
  process.exit(1);
});