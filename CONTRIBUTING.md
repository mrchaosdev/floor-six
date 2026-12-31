# Working on Floor Six

English or Vietnamese, both are fine.

Looking for something to begin with? [Small tasks](docs/small-tasks.md) that are really open.

## Start

| You want to change | You need | Command |
|---|---|---|
| The page, with the recording in it | Node.js 22 or newer | `npm install`, then `npm run dev` |
| 3AM with its server | also [Rust](https://rustup.rs) 1.96 or newer and git | `npm run 3am` |
| 3AM without a key and without cost | the same | `npm run 3am:try` |
| The file that people download | the same | `npm run 3am:pack` |

The first build of the server takes some minutes. After that only what changed is built.

## Before you send something

```bash
npx tsc --noEmit
npm test
cd server
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

- Shapes that go between page and server are in `server/crates/floor-core/src/wire.rs`, and `docs/dev-api.md` explains them. `FLOOR_WRITE=1 cargo test -p floor-core wire` writes `src/dev/wire.ts` from it.
- Every text on the page is there in English and in Vietnamese.
- Every box on the page has a class of its own, named after its file. `npm test` checks it.
- The office has two servers, `src/server/` and `server/crates/floor-server/src/classic/`. Change both, then `cargo build -p floor-server --example office` and `node test/office-both.mjs <the program it made>`.
- No test asks a real model. `test/fake.mjs` and `--fake-model` stand in for them.
- Never put a key into a file, a test or an issue.
