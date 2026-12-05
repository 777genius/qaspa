# Qaspa

**Building a fast, scalable proof-of-work blockDAG with post-quantum transaction security and optional privacy.**

Qaspa builds on [Rusty Kaspa](https://github.com/kaspanet/rusty-kaspa) and its GHOSTDAG foundation. Our goal is to combine parallel block processing and scalable network infrastructure with post-quantum ownership protection and privacy features that users can choose when they need them.

The repository already contains substantial implementation across ML-DSA cryptography, transaction scripts and addresses, wallet master accounts and offline delegation, stealth receiving, native/C/WASM integration surfaces, mining infrastructure, and explorer/API/indexing services. Current work brings these components together into an independently configured Qaspa network with reproducible end-to-end verification.

> **Current security qualification (2026-12-05):** ML-DSA-44 consensus verification and a direct P2PK script exist, but the ordinary wallet transaction signer is not yet integrated for ML-DSA UTXO spends. The current opcode uses an empty FIPS 204 context and the generic transaction-signing hash without an immutable Qaspa chain ID; it is not the proposed Genesis v1 signing domain. Existing stealth receiving/spending uses classical secp256k1 ECDH/Schnorr and is **not post-quantum safe**. The one-time PQ invoice design in [PR #19](https://github.com/qaspa-org/qaspa/pull/19) remains a proposal/VM PoC, not a production wallet, mempool, coinbase or recovery implementation, and has not received an independent cryptographic audit. Do not interpret the project vision as a claim that every current spend is quantum-resistant or that privacy is complete.

[Implemented components](#implemented-components) · [Current work](#current-work-and-pull-requests) · [Research and collaboration](#open-source-research-and-collaboration) · [Build](#installation) · [Services](services/README.md)

## Vision

| Priority | What we are building | Engineering foundation |
| --- | --- | --- |
| **Speed** | Fast transaction processing and a responsive payment experience | Rusty Kaspa's parallel blockDAG processing and GHOSTDAG ordering |
| **Scalability** | A network that can grow in throughput while keeping validation and node resource costs measurable | The Rust node, consensus, networking, storage and indexing stack, with Qaspa-specific benchmarking and resource measurements tracked as release work |
| **Post-quantum security** | Transaction ownership and wallet workflows designed for the post-quantum era | ML-DSA cryptography and existing address/script integration, with full spending and recovery qualification as the next integration milestone |
| **Optional privacy** | Privacy features available by choice, alongside straightforward transparent use | Existing stealth-address and scanning code, plus the proposed post-quantum one-time receive design in [PR #19](https://github.com/qaspa-org/qaspa/pull/19) |

Speed and scalability are architectural priorities, not a published Qaspa throughput result. Post-quantum signatures have different size and verification costs from classical signatures; Qaspa-specific benchmarks and resource limits are part of the release work.

## Implemented components

The following source implementations are available on the default branch. The node and blockDAG foundation come from Rusty Kaspa; Qaspa adds post-quantum, privacy and integration work on top.

| Area | Available implementation | Source |
| --- | --- | --- |
| Rust node and blockDAG | Proof-of-work node, GHOSTDAG ordering, P2P, persistence and RPC infrastructure | [Node](kaspad/), [GHOSTDAG](consensus/src/processes/ghostdag/), [RPC](rpc/) |
| ML-DSA cryptography | Key generation, signing and verification for ML-DSA-44, ML-DSA-65 and ML-DSA-87 using RustCrypto | [Cryptography](crypto/mldsa/src/), [parameter sets](crypto/mldsa/src/params.rs) |
| Transaction integration | ML-DSA-44 address support, direct-public-key output construction and script-VM signature verification | [Addresses](crypto/addresses/src/lib.rs), [scripts](crypto/txscript/src/standard.rs), [integration tests](crypto/txscript/tests/integration_mldsa.rs) |
| Wallet authority and offline workflows | ML-DSA master accounts, signed delegations, and offline signing/applying flows | [Master account](wallet/core/src/account/variants/mldsa_master.rs), [delegations](wallet/core/src/account/delegation.rs), [airgap tests](testing/integration/src/airgap_mldsa.rs) |
| Privacy tooling | Stealth destinations, separate scan/spend keys, view-tag filtering and recipient scanning; optional priority-fee randomization in the wallet API | [Stealth cryptography](crypto/stealth/src/), [wallet scanning](wallet/core/src/utxo/stealth_handler.rs), [fee controls](wallet/README.md#fee-randomization) |
| Integration surfaces | C-compatible ML-DSA bindings, native wallet code and WASM/JavaScript integration surfaces; Flutter wallet source | [C API](crypto/mldsa-ffi/src/lib.rs), [native wallet](wallet/native/), [WASM](wasm/), [Flutter](wallet/flutter/) |
| Applications and operators | Explorer, REST API, indexer, Socket.IO service, pool and faucet source, plus a local testnet controller and miner tooling | [Services](services/README.md), [testnet](testnet/), [Stratum bridge](bridge/docs/README.md) |
| Verification tooling | Unit, property, fuzz and integration suites, local network tooling, API/indexed-data suites and explorer browser tests | [ML-DSA tests](crypto/txscript/tests/), [stealth tests](crypto/stealth/tests/), [wallet fuzzing](wallet/core/fuzz/), [API/indexed-data suites](services/e2e-tests/explorer/), [browser tests](services/explorer/tests/e2e/) |

Library support for three ML-DSA parameter sets is distinct from the current direct-address transaction path, which uses ML-DSA-44. Wallet master/delegation support is also distinct from a fully qualified ordinary post-quantum payment and recovery flow.

## Current work and pull requests

**Status snapshot: 5 December 2026.** The implementation inventory above is based on default-branch commit [`d32b0316`](https://github.com/qaspa-org/qaspa/commit/d32b0316c63b20b87f9bd3341f498c777317cc72). Open PRs contain additional engineering work; their current heads, reviews and checks are the live status source.

| Workstream | Progress | Reference |
| --- | --- | --- |
| Monorepo and application stack | **Merged:** restored the explorer, API, indexer, socket, pool, faucet and shared tooling alongside the Rust core, with component workflows and source provenance | [PR #17](https://github.com/qaspa-org/qaspa/pull/17), [monorepo guide](docs/monorepo.md) |
| Upstream synchronization | **Draft PR:** detailed Rusty Kaspa synchronization plan, source inventory and reconciliation of consensus, wallet, network and service changes | [PR #18](https://github.com/qaspa-org/qaspa/pull/18) |
| Post-quantum private receiving | **Draft PR:** Genesis v1 one-time receive invoice proposal, script-VM proof of concept and supporting key-lifecycle work | [PR #19](https://github.com/qaspa-org/qaspa/pull/19) |
| Security and full-stack integration | **Open PR:** API/readiness improvements, ML-DSA secret-handling hardening, and an automated live-devnet → indexer → database → API → Socket.IO → browser test pipeline | [PR #20](https://github.com/qaspa-org/qaspa/pull/20), [checks](https://github.com/qaspa-org/qaspa/pull/20/checks) |

**Development phase: implementation and end-to-end qualification.** The next release milestones are independent network/genesis identity; post-quantum coinbase and normal wallet spending with recovery; compatible relay, fee and resource accounting; and independent review of the finalized security design.

These milestones build on the code already present. An open PR or a test definition establishes engineering progress; successful release qualification requires completed results for the relevant commit. The current repository is intended for development and controlled test networks, not custody of real assets.

## Privacy and security scope

Optional privacy is part of Qaspa's product vision. The existing code already implements stealth receiving and wallet scanning. That implementation uses classical secp256k1 ECDH/Schnorr cryptography; an ML-DSA master key does not make that delegated spending path post-quantum.

[PR #19](https://github.com/qaspa-org/qaspa/pull/19) develops a separate post-quantum receiving design based on fresh, one-time payment invoices. Its privacy objective is to make a recipient's persistent identity harder to link to individual received outputs, with **transparent amounts**. This depends on private invoice delivery, no invoice reuse and careful wallet behavior; combining inputs can link separate received payments. Full transaction-graph anonymity, hidden amounts and network/IP privacy are separate properties. The invoice proposal and its VM proof of concept still require protocol integration and independent cryptographic review.

The optional-privacy policy, supported output types and activation rules must be reconciled with the final Genesis configuration. Post-quantum authorization, usable recovery and clear privacy guarantees are evaluated together.

## Open-source research and collaboration

Qaspa welcomes protocol developers, wallet teams, node operators and independent cryptographers. The project offers a concrete codebase for researching how post-quantum signatures affect a proof-of-work blockDAG and its surrounding applications.

Proposed collaboration deliverables include:

- **Reusable cryptographic integration:** ML-DSA bindings, test vectors and transaction-validation compatibility tests.
- **Wallet and migration engineering:** explicit key-management and recovery contracts, network-bound signing, and reproducible payment/recovery scenarios.
- **Performance and verification:** measured signature, transaction-size and validation costs, documented resource limits and independently repeatable tests.
- **Controlled pilots:** a local network with observable node, mining, indexing, API and wallet behavior, supported by acceptance criteria and published results.

These proposed outputs overlap with the open-source research, migration-tooling and pilot areas described in [Binance's Post-Quantum Support Program announcement of 5 December 2026](https://www.binance.com/en/square/post/395537984563408). Qaspa is independently maintained; this reference describes thematic alignment, not confirmed eligibility or support. Any funding or partnership will be announced explicitly.

Collaboration proposals should identify the component, deliverable, acceptance criteria, schedule and budget. Contribute through a [Qaspa pull request](https://github.com/qaspa-org/qaspa/pulls), or discuss a specific workstream in its existing PR.

## Repository map

| Path | Purpose |
| --- | --- |
| [`consensus/`](consensus/), [`kaspad/`](kaspad/), [`protocol/`](protocol/) | Node, consensus and P2P foundation |
| [`crypto/`](crypto/) | ML-DSA, transaction scripts, hashes and stealth primitives |
| [`wallet/`](wallet/), [`cli/`](cli/), [`wasm/`](wasm/) | Wallet, command-line and SDK integration |
| [`bridge/`](bridge/), [`mining/`](mining/) | Mining and Stratum integration |
| [`services/`](services/README.md) | Explorer and application/operator services |
| [`testnet/`](testnet/), [`testing/`](testing/) | Local network orchestration and integration tooling |
| [`docs/`](docs/) | Architecture, operator guides and engineering history |

## Quick start

The canonical repository is [qaspa-org/qaspa](https://github.com/qaspa-org/qaspa); its default branch is `master`. Install the platform prerequisites below first. The Rust workspace currently declares Rust **1.88.0 or newer**.

```sh
git clone https://github.com/qaspa-org/qaspa.git
cd qaspa
cargo build --release --locked --bin kaspad
cargo run --release --bin kaspad -- --help
```

For applications, start with the [services overview](services/README.md) and [monorepo guide](docs/monorepo.md). Explorer development uses Node.js 22:

```sh
cd services/explorer
npm ci
npm run dev
```

## Installation
  <details>
  <summary>Building on Linux</summary>

  1. Install general prerequisites

      ```bash
      sudo apt install curl git build-essential libssl-dev pkg-config
      ```

  2. Install Protobuf (required for gRPC)

      ```bash
      sudo apt install protobuf-compiler libprotobuf-dev #Required for gRPC
      ```
  3. Install the clang toolchain (required for RocksDB and WASM secp256k1 builds)

      ```bash
      sudo apt-get install clang-format clang-tidy \
      clang-tools clang clangd libc++-dev \
      libc++1 libc++abi-dev libc++abi1 \
      libclang-dev libclang1 liblldb-dev \
      libllvm-ocaml-dev libomp-dev libomp5 \
      lld lldb llvm-dev llvm-runtime \
      llvm python3-clang
      ```
  4. Install the [rust toolchain](https://rustup.rs/)

     If you already have rust installed, update it by running: `rustup update`
  5. Install wasm-pack
      ```bash
      cargo install wasm-pack
      ```
  6. Install wasm32 target
      ```bash
      rustup target add wasm32-unknown-unknown
      ```
  7. Clone the repo
      ```bash
      git clone https://github.com/qaspa-org/qaspa.git
      cd qaspa
      ```
  </details>



  <details>
  <summary>Building on Windows</summary>


  1. [Install Git for Windows](https://gitforwindows.org/) or an alternative Git distribution.

  2. Install [Protocol Buffers](https://github.com/protocolbuffers/protobuf/releases/download/v21.10/protoc-21.10-win64.zip) and add the `bin` directory to your `Path`


3. Install [LLVM-15.0.6-win64.exe](https://github.com/llvm/llvm-project/releases/download/llvmorg-15.0.6/LLVM-15.0.6-win64.exe)

    Add the `bin` directory of the LLVM installation (`C:\Program Files\LLVM\bin`) to PATH

    set `LIBCLANG_PATH` environment variable to point to the `bin` directory as well

    **IMPORTANT:** Due to C++ dependency configuration issues, LLVM `AR` installation on Windows may not function correctly when switching between WASM and native C++ code compilation (native `RocksDB+secp256k1` vs WASM32 builds of `secp256k1`). Unfortunately, manually setting `AR` environment variable also confuses C++ build toolchain (it should not be set for native but should be set for WASM32 targets). Currently, the best way to address this, is as follows: after installing LLVM on Windows, go to the target `bin` installation directory and copy or rename `LLVM_AR.exe` to `AR.exe`.

  4. Install the [rust toolchain](https://rustup.rs/)

     If you already have rust installed, update it by running: `rustup update`
  5. Install wasm-pack
      ```bash
      cargo install wasm-pack
      ```
  6. Install wasm32 target
      ```bash
      rustup target add wasm32-unknown-unknown
      ```
  7. Clone the repo
      ```bash
      git clone https://github.com/qaspa-org/qaspa.git
      cd qaspa
      ```
 </details>


  <details>
  <summary>Building on Mac OS</summary>


  1. Install Protobuf (required for gRPC)
      ```bash
      brew install protobuf
      ```
  2. Install llvm.

      The default XCode installation of `llvm` does not support WASM build targets.
To build WASM on MacOS you need to install `llvm` from homebrew (at the time of writing, the llvm version for MacOS is 16.0.1).
      ```bash
      brew install llvm
      ```

      **NOTE:** Homebrew can use different keg installation locations depending on your configuration. For example:
      - `/opt/homebrew/opt/llvm` -> `/opt/homebrew/Cellar/llvm/16.0.1`
      - `/usr/local/Cellar/llvm/16.0.1`

      To determine the installation location you can use `brew list llvm` command and then modify the paths below accordingly:
      ```bash
      % brew list llvm
      /usr/local/Cellar/llvm/16.0.1/bin/FileCheck
      /usr/local/Cellar/llvm/16.0.1/bin/UnicodeNameMappingGenerator
      ...
      ```
      If you have `/opt/homebrew/Cellar`, then you should be able to use `/opt/homebrew/opt/llvm`.

      Add the following to your `~/.zshrc` file:
      ```bash
      export PATH="/opt/homebrew/opt/llvm/bin:$PATH"
      export LDFLAGS="-L/opt/homebrew/opt/llvm/lib"
      export CPPFLAGS="-I/opt/homebrew/opt/llvm/include"
      export AR=/opt/homebrew/opt/llvm/bin/llvm-ar
      ```

      Reload the `~/.zshrc` file
      ```bash
      source ~/.zshrc
      ```
  3. Install the [rust toolchain](https://rustup.rs/)

     If you already have rust installed, update it by running: `rustup update`
  4. Install wasm-pack
      ```bash
      cargo install wasm-pack
      ```
  5. Install wasm32 target
      ```bash
      rustup target add wasm32-unknown-unknown
      ```
  6. Clone the repo
      ```bash
      git clone https://github.com/qaspa-org/qaspa.git
      cd qaspa
      ```

 </details>

 <details>
 <summary> Building with Docker </summary>

  You can build the project using Docker in two ways: a simple single-architecture build, or a multi-architecture build using the provided script.

  #### 1. Simple Docker Build

  To build for your current architecture (e.g., `linux/amd64`):

  ```sh
  docker build -f docker/Dockerfile.kaspad -t qaspa-kaspad:dev .
  ```

  Replace `Dockerfile.kaspad` with the appropriate Dockerfile for your target (`kaspad`, `kaspa-wallet`, `rothschild`, or `simpa`).

  #### 2. Multi-Architecture Build

  To build images for multiple architectures (e.g., `linux/amd64` and `linux/arm64`) and optionally push them to a registry, use the `build-docker-multi-arch.sh` script:

  ```sh
  ./build-docker-multi-arch.sh --tag <tag> --artifact <artifact> [--arches "<arches>"] [--push]
  ```

  - `--tag <tag>`: **(required)** The Docker image tag to use.
  - `--artifact <artifact>`: The build target/artifact (default: `kaspad`). Must match the Dockerfile name, e.g., `kaspad` for `Dockerfile.kaspad`.
  - `--arches "<arches>"`: Space-separated list of architectures (default: `"linux/amd64 linux/arm64"`).
  - `--push`: If specified, the built images will be pushed to your Docker registry.

  **Examples:**

  Build and push a multi-arch image for `kaspad`:

  ```sh
  ./build-docker-multi-arch.sh --tag myrepo/qaspa-kaspad:dev --artifact kaspad --push
  ```

  Build a multi-arch image for `kaspa-wallet` without pushing:

  ```sh
  ./build-docker-multi-arch.sh --tag kaspa-wallet:test --artifact kaspa-wallet
  ```

  **Note:**  
  In order to use `build-docker-multi-arch.sh`, you need Docker with Buildx enabled.
 </details>

## Local node and wallet development

Use an explicitly selected local development network and test data. The node binary and many crate names retain their upstream `kaspa`/`kaspad` names; inherited network names are not proof of an independently configured Qaspa mainnet.

```sh
cargo run --release --bin kaspad -- --devnet --enable-unsynced-mining --utxoindex --rpclisten=127.0.0.1 --rpclisten-borsh=127.0.0.1
```

See the [testnet Makefile](testnet/Makefile) for multi-node/controller/miner tooling, the [wallet guide](wallet/README.md) for native/WASM development, and the [offline master guide](docs/guides/master_cold_storage.md) for delegation workflows. Final network defaults and the complete PQ payment path are tracked in the workstreams above.

For WASM build targets, follow the [SDK guide](wasm/README.md). The pool's local Node.js SDK can be built from the repository root with `(cd wasm && bash build-node)`. For Stratum setup, use the [bridge guide](bridge/docs/README.md). Discuss Qaspa-specific implementation work in the [relevant pull request](https://github.com/qaspa-org/qaspa/pulls).

## Development and verification

Run Rust commands from the repository root:

```sh
cargo test --release -p kaspa-mldsa
cargo test --release -p kaspa-txscript
cargo test --release
# Optional nextest runner:
cargo nextest run --release
# Repository lint/check entry point:
./check
```

Network, fuzz, service and hardware scenarios have their own prerequisites. Consult the relevant suites and [monorepo guide](docs/monorepo.md) before running them. [GitHub Actions](https://github.com/qaspa-org/qaspa/actions) and each PR's checks provide the results for specific commits; a component test alone does not establish the full payment/recovery lifecycle.

The inherited [Simpa framework](simpa/) supports network simulation and validation benchmarking. Use `cargo run --release --bin simpa -- --help` to inspect its options. Simulation results and upstream Kaspa throughput should be attributed to the configuration and code actually tested.

## Upstream and licensing

Qaspa builds on the engineering of [Rusty Kaspa](https://github.com/kaspanet/rusty-kaspa). GHOSTDAG, the inherited Rust node and upstream release history remain attributable to Kaspa; Qaspa's network configuration, cryptographic extensions and release qualification are maintained here.

The root code is covered by the [ISC license](LICENSE). Restored service components retain their own licenses and notices, including GPL-3.0 for the indexer and MIT for the socket service. See the [monorepo provenance guide](docs/monorepo.md#source-preservation-and-provenance) and component license files before reuse.
