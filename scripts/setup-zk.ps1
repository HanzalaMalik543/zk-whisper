$ErrorActionPreference = "Stop"

Write-Host "ZK-Whisper Phase 2: Zero-Knowledge Circuit Setup" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/8] Ensuring required directories exist..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path "circuits/build" | Out-Null
New-Item -ItemType Directory -Force -Path "public/zk" | Out-Null
New-Item -ItemType Directory -Force -Path "contracts" | Out-Null

$ptauFile = "circuits/build/powersOfTau28_hez_final_14.ptau"
if (-not (Test-Path $ptauFile)) {
    Write-Host "[2/8] Generating local Powers of Tau file (power 14)..." -ForegroundColor Yellow
    npx snarkjs powersoftau new bn128 14 circuits/build/pot14_0000.ptau
    npx snarkjs powersoftau contribute circuits/build/pot14_0000.ptau circuits/build/pot14_0001.ptau --name="ZK-Whisper Local PoT" -e="zk-whisper-pot-entropy-2026"
    npx snarkjs powersoftau prepare phase2 circuits/build/pot14_0001.ptau $ptauFile
} else {
    Write-Host "[2/8] Powers of Tau file already exists, skipping generation" -ForegroundColor Green
}

Write-Host "[3/8] Compiling membership circuit..." -ForegroundColor Yellow
circom circuits/membership/membership.circom --r1cs --wasm --sym -o circuits/build

Write-Host "[4/8] Running Groth16 setup..." -ForegroundColor Yellow
npx snarkjs groth16 setup circuits/build/membership.r1cs $ptauFile circuits/build/membership_0000.zkey

Write-Host "[5/8] Contributing to ceremony..." -ForegroundColor Yellow
npx snarkjs zkey contribute circuits/build/membership_0000.zkey circuits/build/membership_0001.zkey --name="First contribution" -v -e="random entropy"

Write-Host "[6/8] Applying random beacon..." -ForegroundColor Yellow
npx snarkjs zkey beacon circuits/build/membership_0001.zkey public/zk/membership_final.zkey 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f 10 -n="Final Beacon"

Write-Host "[7/8] Copying WASM artifact to public/zk..." -ForegroundColor Yellow
Copy-Item -Path "circuits/build/membership_js/membership.wasm" -Destination "public/zk/membership.wasm" -Force

Write-Host "[8/8] Exporting verification key and Solidity verifier..." -ForegroundColor Yellow
npx snarkjs zkey export verificationkey public/zk/membership_final.zkey public/zk/verification_key.json
npx snarkjs zkey export solidityverifier public/zk/membership_final.zkey contracts/Groth16Verifier.sol

Write-Host ""
Write-Host "Setup complete! Run 'npm run zk:check' to verify artifacts." -ForegroundColor Cyan
