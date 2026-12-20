pragma circom 2.1.6;

include "../../node_modules/circomlib/circuits/poseidon.circom";
include "../../node_modules/circomlib/circuits/switcher.circom";

template MerkleTreeInclusionProof(levels) {
    signal input leaf;
    signal input pathElements[levels];
    signal input pathIndices[levels];
    signal output root;

    component hashers[levels];
    component switchers[levels];

    signal hashes[levels + 1];
    hashes[0] <== leaf;

    for (var i = 0; i < levels; i++) {
        pathIndices[i] * (1 - pathIndices[i]) === 0;

        switchers[i] = Switcher();
        switchers[i].sel <== pathIndices[i];
        switchers[i].L <== hashes[i];
        switchers[i].R <== pathElements[i];

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== switchers[i].outL;
        hashers[i].inputs[1] <== switchers[i].outR;

        hashes[i + 1] <== hashers[i].out;
    }

    root <== hashes[levels];
}

template Membership(levels) {
    signal input identitySecret;
    signal input pathElements[levels];
    signal input pathIndices[levels];
    signal input merkleRoot;
    signal input reportHash;
    signal input orgId;
    signal input epochId;
    signal output nullifierHash;

    component leafHasher = Poseidon(1);
    leafHasher.inputs[0] <== identitySecret;
    signal leaf;
    leaf <== leafHasher.out;

    component tree = MerkleTreeInclusionProof(levels);
    tree.leaf <== leaf;
    for (var i = 0; i < levels; i++) {
        tree.pathElements[i] <== pathElements[i];
        tree.pathIndices[i] <== pathIndices[i];
    }

    merkleRoot === tree.root;

    component nullifierHasher = Poseidon(3);
    nullifierHasher.inputs[0] <== identitySecret;
    nullifierHasher.inputs[1] <== epochId;
    nullifierHasher.inputs[2] <== orgId;
    nullifierHash <== nullifierHasher.out;

    signal reportHashSquare;
    reportHashSquare <== reportHash * reportHash;
    signal orgIdSquare;
    orgIdSquare <== orgId * orgId;
}

component main { public [merkleRoot, reportHash, orgId, epochId] } = Membership(10);