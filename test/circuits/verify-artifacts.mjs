import { readFileSync, existsSync } from "fs";

const REQUIRED_FILES = [
  "public/zk/membership.wasm",
  "public/zk/membership_final.zkey",
  "public/zk/verification_key.json",
  "contracts/Groth16Verifier.sol",
];

const EXPECTED_N_PUBLIC = 5;
const EXPECTED_PROTOCOL = "groth16";

function checkFileExists(filePath) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
}

async function verifyArtifacts() {
  process.stdout.write("Verifying ZK artifacts...\n");

  for (const file of REQUIRED_FILES) {
    checkFileExists(file);
    process.stdout.write(`  ✓ ${file} exists\n`);
  }

  const vkeyContent = readFileSync("public/zk/verification_key.json", "utf8");
  const vkey = JSON.parse(vkeyContent);

  if (vkey.protocol !== EXPECTED_PROTOCOL) {
    throw new Error(
      `Invalid protocol: expected "${EXPECTED_PROTOCOL}", got "${vkey.protocol}"`
    );
  }
  process.stdout.write(`  ✓ Protocol is ${EXPECTED_PROTOCOL}\n`);

  if (vkey.nPublic !== EXPECTED_N_PUBLIC) {
    throw new Error(
      `Invalid nPublic: expected ${EXPECTED_N_PUBLIC}, got ${vkey.nPublic}`
    );
  }
  process.stdout.write(`  ✓ nPublic is ${EXPECTED_N_PUBLIC}\n`);

  const verifierContent = readFileSync(
    "contracts/Groth16Verifier.sol",
    "utf8"
  );
  const signaturePattern = /uint\[5\]\s+calldata\s+_pubSignals/;
  if (!signaturePattern.test(verifierContent)) {
    throw new Error(
      "Groth16Verifier.sol does not contain expected 5-signal signature"
    );
  }
  process.stdout.write(
    "  ✓ Groth16Verifier.sol contains uint[5] calldata _pubSignals\n"
  );

  process.stdout.write("\nAll ZK artifacts verified successfully!\n");
}

verifyArtifacts().catch((error) => {
  process.stderr.write(`Error: ${error.message}\n`);
  process.exit(1);
});