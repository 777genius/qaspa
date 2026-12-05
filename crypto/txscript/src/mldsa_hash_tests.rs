//! Proof-of-concept tests for the compact ML-DSA key-hash output proposed for Qaspa Genesis v1.
//!
//! These tests exercise the existing script VM only. They do not add an address version,
//! standardness policy, wallet signer, or claim that the output is relayable today.
//!
//! IMPORTANT: the harness signs with the current legacy `kaspa_mldsa::try_sign` wrapper,
//! which currently uses deterministic ML-DSA signing and the empty context. This is only
//! a VM opcode/stack proof-of-concept; it is not the proposed Genesis signing contract.
//! Genesis requires hedged signing, a fixed ML-DSA context and a chain-bound sighash.

use blake2b_simd::Params;
use kaspa_consensus_core::{
    constants::TX_VERSION,
    hashing::sighash::{SigHashReusedValuesUnsync, calc_schnorr_signature_hash},
    hashing::sighash_type::SIG_HASH_ALL,
    subnets::SUBNETWORK_ID_NATIVE,
    tx::{
        PopulatedTransaction, ScriptPublicKey, Transaction, TransactionId, TransactionInput,
        TransactionOutpoint,
        TransactionOutput, UtxoEntry,
    },
};
use kaspa_mldsa::{MlDsaLevel, generate_keypair, try_sign};
use smallvec::SmallVec;

use crate::caches::Cache;
use crate::opcodes::codes;
use crate::script_builder::ScriptBuilder;
use crate::script_class::ScriptClass;
use crate::{TxScriptEngine, TxScriptError};

fn key_hash_output_script(public_key: &[u8]) -> Vec<u8> {
    let digest = Params::new().hash_length(32).to_state().update(public_key).finalize();
    let mut script = vec![codes::OpDup, codes::OpBlake2b, codes::OpData32];
    script.extend_from_slice(digest.as_bytes());
    script.extend([codes::OpEqualVerify, codes::OpCheckSigMLDSA]);
    assert_eq!(script.len(), 37);
    script
}

fn push_signature_and_public_key(signature: &[u8], public_key: &[u8]) -> Vec<u8> {
    let mut builder = ScriptBuilder::new();
    builder.add_data(signature).expect("signature push must be canonical");
    builder.add_data(public_key).expect("public key push must be canonical");
    builder.drain()
}

fn execute_spend(
    signature_script: Vec<u8>,
    utxo_entry: &UtxoEntry,
    outpoint: TransactionOutpoint,
) -> Result<u8, TxScriptError> {
    let input = TransactionInput::new(outpoint, signature_script, 0, 1);
    let output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let tx = Transaction::new(
        TX_VERSION,
        vec![input.clone()],
        vec![output],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let populated = PopulatedTransaction::new(&tx, vec![utxo_entry.clone()]);
    let reused_values = SigHashReusedValuesUnsync::new();
    let sig_cache = Cache::new(0);
    let mut vm = TxScriptEngine::from_transaction_input(
        &populated,
        &input,
        0,
        utxo_entry,
        &reused_values,
        &sig_cache,
    );
    vm.execute()?;
    Ok(vm.used_sig_ops())
}

#[test]
fn compact_mldsa_key_hash_script_is_currently_nonstandard() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let script_public_key = ScriptPublicKey::new(
        0,
        SmallVec::from_vec(key_hash_output_script(keypair.public_key.as_bytes())),
    );

    // The VM understands the script, but ScriptClass has no PQ key-hash variant yet,
    // so the current mempool standardness gate rejects this output.
    assert_eq!(
        ScriptClass::from_script(&script_public_key),
        ScriptClass::NonStandard,
    );
}

#[test]
fn compact_mldsa_key_hash_script_is_37_bytes_and_executes_in_vm() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let public_key = keypair.public_key.as_bytes();
    let output_script = key_hash_output_script(public_key);
    let script_public_key = ScriptPublicKey::new(0, SmallVec::from_vec(output_script));

    let outpoint = TransactionOutpoint::new(TransactionId::from_bytes([7u8; 32]), 0);
    let unsigned_input = TransactionInput::new(outpoint, vec![], 0, 1);
    let unsigned_output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let unsigned_tx = Transaction::new(
        TX_VERSION,
        vec![unsigned_input],
        vec![unsigned_output.clone()],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let utxo_entry = UtxoEntry::new(1_000, script_public_key, 0, false);
    let unsigned_populated = PopulatedTransaction::new(&unsigned_tx, vec![utxo_entry.clone()]);
    let sighash = calc_schnorr_signature_hash(
        &unsigned_populated,
        0,
        SIG_HASH_ALL,
        &SigHashReusedValuesUnsync::new(),
    );

    let signature =
        try_sign(sighash.as_bytes(), &keypair.secret_key).expect("sign ML-DSA transaction hash");
    let mut signature_with_hash_type = signature.as_bytes().to_vec();
    signature_with_hash_type.push(SIG_HASH_ALL.to_u8());
    let signature_script = push_signature_and_public_key(&signature_with_hash_type, public_key);

    // The signature script is intentionally 3,739 bytes. It is consensus-script valid,
    // but current mempool standardness caps it at 2,500 bytes; relay-policy coverage lives
    // in the mining/mempool tests added with the production integration.
    assert_eq!(signature_script.len(), 3_739);
    assert_eq!(
        execute_spend(signature_script, &utxo_entry, outpoint).expect("valid PQ spend"),
        1,
    );
}

#[test]
fn compact_mldsa_key_hash_script_rejects_wrong_public_key() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let wrong_keypair =
        generate_keypair(MlDsaLevel::Level2).expect("generate second ML-DSA-44 keypair");
    let public_key = keypair.public_key.as_bytes();
    let script_public_key =
        ScriptPublicKey::new(0, SmallVec::from_vec(key_hash_output_script(public_key)));
    let outpoint = TransactionOutpoint::new(TransactionId::from_bytes([8u8; 32]), 0);
    let unsigned_input = TransactionInput::new(outpoint, vec![], 0, 1);
    let unsigned_output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let unsigned_tx = Transaction::new(
        TX_VERSION,
        vec![unsigned_input],
        vec![unsigned_output],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let utxo_entry = UtxoEntry::new(1_000, script_public_key, 0, false);
    let unsigned_populated = PopulatedTransaction::new(&unsigned_tx, vec![utxo_entry.clone()]);
    let sighash = calc_schnorr_signature_hash(
        &unsigned_populated,
        0,
        SIG_HASH_ALL,
        &SigHashReusedValuesUnsync::new(),
    );
    let signature =
        try_sign(sighash.as_bytes(), &keypair.secret_key).expect("sign ML-DSA transaction hash");
    let mut signature_with_hash_type = signature.as_bytes().to_vec();
    signature_with_hash_type.push(SIG_HASH_ALL.to_u8());
    let signature_script = push_signature_and_public_key(
        &signature_with_hash_type,
        wrong_keypair.public_key.as_bytes(),
    );

    assert_eq!(
        execute_spend(signature_script, &utxo_entry, outpoint),
        Err(TxScriptError::VerifyError),
    );
}


#[test]
fn compact_mldsa_key_hash_script_rejects_invalid_signature() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let public_key = keypair.public_key.as_bytes();
    let script_public_key =
        ScriptPublicKey::new(0, SmallVec::from_vec(key_hash_output_script(public_key)));
    let outpoint = TransactionOutpoint::new(TransactionId::from_bytes([9u8; 32]), 0);
    let unsigned_input = TransactionInput::new(outpoint, vec![], 0, 1);
    let unsigned_output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let unsigned_tx = Transaction::new(
        TX_VERSION,
        vec![unsigned_input],
        vec![unsigned_output],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let utxo_entry = UtxoEntry::new(1_000, script_public_key, 0, false);
    let unsigned_populated = PopulatedTransaction::new(&unsigned_tx, vec![utxo_entry.clone()]);
    let sighash = calc_schnorr_signature_hash(
        &unsigned_populated,
        0,
        SIG_HASH_ALL,
        &SigHashReusedValuesUnsync::new(),
    );
    let signature =
        try_sign(sighash.as_bytes(), &keypair.secret_key).expect("sign ML-DSA transaction hash");
    let mut signature_with_hash_type = signature.as_bytes().to_vec();
    signature_with_hash_type[0] ^= 1;
    signature_with_hash_type.push(SIG_HASH_ALL.to_u8());
    let signature_script = push_signature_and_public_key(&signature_with_hash_type, public_key);

    assert_eq!(
        execute_spend(signature_script, &utxo_entry, outpoint),
        Err(TxScriptError::EvalFalse),
    );
}

#[test]
fn compact_mldsa_key_hash_script_rejects_malformed_public_key_length() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let valid_public_key = keypair.public_key.as_bytes();
    let malformed_public_key = &valid_public_key[..valid_public_key.len() - 1];
    let script_public_key = ScriptPublicKey::new(
        0,
        SmallVec::from_vec(key_hash_output_script(malformed_public_key)),
    );
    let outpoint = TransactionOutpoint::new(TransactionId::from_bytes([10u8; 32]), 0);
    let unsigned_input = TransactionInput::new(outpoint, vec![], 0, 1);
    let unsigned_output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let unsigned_tx = Transaction::new(
        TX_VERSION,
        vec![unsigned_input],
        vec![unsigned_output],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let utxo_entry = UtxoEntry::new(1_000, script_public_key, 0, false);
    let unsigned_populated = PopulatedTransaction::new(&unsigned_tx, vec![utxo_entry.clone()]);
    let sighash = calc_schnorr_signature_hash(
        &unsigned_populated,
        0,
        SIG_HASH_ALL,
        &SigHashReusedValuesUnsync::new(),
    );
    let signature =
        try_sign(sighash.as_bytes(), &keypair.secret_key).expect("sign ML-DSA transaction hash");
    let mut signature_with_hash_type = signature.as_bytes().to_vec();
    signature_with_hash_type.push(SIG_HASH_ALL.to_u8());
    let signature_script =
        push_signature_and_public_key(&signature_with_hash_type, malformed_public_key);

    assert!(
        execute_spend(signature_script, &utxo_entry, outpoint).is_err(),
        "a key-hash commitment to a malformed ML-DSA public key must not be spendable"
    );
}

#[test]
fn compact_mldsa_key_hash_script_rejects_malformed_signature_length() {
    let keypair = generate_keypair(MlDsaLevel::Level2).expect("generate ML-DSA-44 keypair");
    let public_key = keypair.public_key.as_bytes();
    let script_public_key =
        ScriptPublicKey::new(0, SmallVec::from_vec(key_hash_output_script(public_key)));
    let outpoint = TransactionOutpoint::new(TransactionId::from_bytes([11u8; 32]), 0);
    let unsigned_input = TransactionInput::new(outpoint, vec![], 0, 1);
    let unsigned_output = TransactionOutput::new(
        900,
        ScriptPublicKey::new(0, SmallVec::from_vec(vec![codes::OpTrue])),
    );
    let unsigned_tx = Transaction::new(
        TX_VERSION,
        vec![unsigned_input],
        vec![unsigned_output],
        0,
        SUBNETWORK_ID_NATIVE,
        0,
        vec![],
    );
    let utxo_entry = UtxoEntry::new(1_000, script_public_key, 0, false);
    let unsigned_populated = PopulatedTransaction::new(&unsigned_tx, vec![utxo_entry.clone()]);
    let sighash = calc_schnorr_signature_hash(
        &unsigned_populated,
        0,
        SIG_HASH_ALL,
        &SigHashReusedValuesUnsync::new(),
    );
    let signature =
        try_sign(sighash.as_bytes(), &keypair.secret_key).expect("sign ML-DSA transaction hash");
    let mut malformed_signature = signature.as_bytes().to_vec();
    malformed_signature.pop();
    malformed_signature.push(SIG_HASH_ALL.to_u8());
    let signature_script = push_signature_and_public_key(&malformed_signature, public_key);

    assert!(
        execute_spend(signature_script, &utxo_entry, outpoint).is_err(),
        "a truncated ML-DSA signature must not be spendable"
    );
}
