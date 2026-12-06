# Oracle Blocks

A Blockly editor for the published Oracle AST. Search a card, inspect its blocks,
and build new cards by dragging actions, selectors, values and abilities into
typed sockets. Blocks ↔ AST is the primary interface. Rust in WebAssembly checks
scope, targets, result references, schema and complete IR before export.

The optional **Oracle text** panel uses published `oracle-ir-grammar` to parse
wording into AST and generate wording from the current AST. Parsing can refuse
or return several readings; each reading is shown before explicit application.
Printing succeeds only when Grammar verifies its wording against the current
meaning. Unsupported projections show a refusal; the app never presents old
wording as the output of edited blocks.

## Build and run

Requirements: stable Rust, Python 3.11+, Node.js for browser tests, the
`wasm32-unknown-unknown` target and `wasm-bindgen-cli` **0.2.127**.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.127 --locked
web/build.sh
python3 -m http.server --directory build 8080
```

Open http://localhost:8080 or the generated `build/index.html` directly. The
standalone HTML embeds Blockly, the Rust Wasm validator, optional Grammar and a
compressed card catalog; the editor makes no runtime network requests. Grammar
loads lazily in the validation worker. The browser keeps integer fields exactly,
including values outside JavaScript's safe-number range.

The default build fetches a checksum-pinned catalog release using
`catalog.lock.json`. The catalog contains 34,030 records assembled from the
published Oracle Grammar 0.20.0 face bundle. Assembly uses the release's source
record and face identities to preserve complete multi-face cards and layouts.

To prepare a catalog from a downloaded face release, run
`python3 tools/catalog.py assemble BUNDLE_DIR cards.jsonl --manifest-sha256 SHA256`
with the manifest SHA-256 from the release. Compress the JSONL with
`gzip -n -9 -c cards.jsonl > cards.jsonl.gz` before publishing the catalog asset.

Set `ORACLE_BLOCKS_CATALOG=/path/to/cards.jsonl` to build with another owned
UnifiedCard JSONL export (or version-1 portable records with a `card` member).
Every record is validated without silently discarding unknown fields. Set
`ORACLE_BLOCKS_BUILD` to change intermediates; pass an output HTML path to
`web/build.sh` to change the final destination. A partial face export must not be
presented as a complete multi-face card; catalog producers own that assembly.

## Tests

```sh
cargo test --locked --workspace --features oracle-text
python3 -m unittest discover -s tools
npm --prefix web ci
npx --prefix web playwright install chromium
npm --prefix web run test:all -- "$PWD/build/index.html"
```

Browser tests exercise the real embedded Wasm, block editing, search, typed
selectors, round trips, current-schema imports, named bindings, unsafe integer boundaries,
optional controls, and Oracle parse/edit/verified print/refusal. CI builds the
standalone HTML and retains it as an artifact after these checks.

## AST and validation

Oracle Blocks uses `oracle-ir-contract` 0.18.0 and `oracle-ir-grammar` 0.20.0
from Oracle Grammar (schema 240). The catalog builder derives the block schema
from the published Rust declarations. The editor accepts IR and saved workspaces
from its current AST schema. [Oracle Grammar](https://github.com/vishvananda/oracle-grammar) · [Editor design notes](web/README.md)

## License

Oracle Blocks is licensed under the Apache License, Version 2.0. [License](LICENSE)

Bundled Blockly is distributed under its own Apache 2.0 notice. [Blockly license](web/vendor/LICENSE.blockly)

Magic card names and Oracle text belong to Wizards of the Coast. Oracle Blocks
is an unofficial fan project. [Wizards Fan Content Policy](https://company.wizards.com/fancontentpolicy)
