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

## Add a ready-made job

These steps were followed from first to last to make "Get ready for a baby". Your editor will point at most of them: as soon as the first one is there, TypeScript names every list that misses the new job.

1. **Give it a short name** in `LIBRARY` in `src/team/library/match.ts`, such as `"baby"`.
2. **Say how people ask for it**, in `KINDS` in the same file. The first expression finds it, the second says when it is something else after all: "baby shower" is a party. Requests arrive there in small letters and without accents, so write `don em be`, not `đón em bé`.
3. **Write the parts** in one of the files of `src/team/library/`. `family.ts` is short and good to copy. Three to five parts, at least two that start at once, and a goal for each that can be counted or pointed at.
   - `t("tiếng Việt", "English")` picks the language, `m(amount)` writes money, `at("4 weeks before", -28)` adds the real date when there is one.
   - `…` is a gap the visitor fills in. Never make up a price, a name, a law or a phone number. Write the gap.
   - Exactly one part has a `slip`: what the checker says, then the wrong piece, then the right one. Choose a mistake that people really make.
   - Where a table has a last row called "Total" or "Tổng", the rows above have to add up. `shareMoney` divides an amount without losing any.
   - Health, law and money: say who really decides, such as a doctor, and put it in `todo`.
4. **Add the list** to `ALL` in `src/team/library/index.ts`, if you began a new file.
5. **Give it a page**: an address in both languages in `src/content/job-addresses.ts`, a title and one sentence in `src/content/job-pages.ts`.
6. **Give it an example** in both languages in `src/content/examples.ts`. It has to start at once, without a question back.
7. **Add six ways of asking** to `SAID` in `test/run.mjs`. The first three in Vietnamese, the fourth in English. The checks change numbers in them and try everything.
8. Run `npx tsc --noEmit` and `npm test`, then `npm run dev` and read your job the way a visitor does. In both languages.

The page, its picture for links, the map of the site and the number of jobs on the page follow by themselves.

## Add a look

A look is a room, colours, and the way the team talks. "Phú Ông" is a good one to copy.

1. **The words**: copy `src/content/looks/farm.ts`, give it an `id`, a `name`, a `lang`, its `colors` and its texts. `{lead}`, `{gather}`, `{analyse}`, `{make1}`, `{make2}` and `{review}` become today's names.
2. **The list**: add the id to `Look` in `src/content/looks.ts`, and the look to `LOOKS` and `FETCH`. Add the id to the check in `src/team/kept.ts`, or an unfinished job is not found again.
3. **The room**: copy `src/scene/farm.ts`. It draws the floor once, and whatever moves on every frame. Where people sit is in `src/scene/world.ts`, and is the same for every look. `deskList()` has a desk for everybody, also for people a visitor added.
4. **Show it**: load the room in `src/components/Office/Office.tsx`, next to `fetchFarm`.
5. **Look at it** with `?look=your-id`, on a phone and at about 1900 by 900. Text on a colour needs a contrast of 4.5 to 1. Add the id to the list in `test/browser/access.test.mjs`, and `npm run test:browser` measures it.

## Add a language

There are two, and the code often says `lang === "vi" ? … : …`. A third one is a bigger piece of work, so open an issue first and say who will read the texts. The order that works:

1. Add it to `Lang` in `src/team/jobs.ts`. TypeScript then names the lists that miss it.
2. Copy `src/content/en/` to a folder of its own and translate it. Add the folder to `FETCH` in `src/content/speech.ts`, and a look in that language to `src/content/looks/`.
3. Find the pairs that TypeScript cannot see: `grep -rn 'lang === "vi"' src build`. Each becomes a list with one text for each language.
4. The ready-made jobs are written with `t(vi, en)`. Until they have the new language, they should say so and not mix two.
5. Dates, amounts and numbers: `src/team/library/facts.ts` reads what people type, `kit.ts` writes it.

Somebody who grew up with the language has to read every text before it goes out. A translation by a machine is a draft.
