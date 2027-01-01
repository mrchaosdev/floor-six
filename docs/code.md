# The code

Start in `src/App.tsx`. Colours, corners and speeds are in `src/styles/tokens.css`.

```
src/
  components/   one folder per component, with an index.ts to import it from
  team/         the agents: who they are, their jobs, what they hand over and what it costs
  dev/          what the 3AM desk knows, and the recording it plays on the web
  server/       the server half of the office, with the keys
  scene/        the drawings of the room, the yard and the night
  content/      every text on the page, and the three looks
  lib/          small helpers
  styles/       tokens, animations and global CSS
server/         the Rust server for 3AM: files, git, terminal, tests and the team
build/          what the build adds: a file, a picture and a line in the sitemap for each page
test/           the checks, a stand-in for the APIs, and the practice project
```

Parts that only one component uses live in its folder, such as `components/Workspace/Log.tsx`. Import a component from its folder: `@/components/Workspace`.

- `src/content/pages.ts`: the pages, their addresses and titles; `src/components/FloorSix/usePage.ts` moves between them, and `build/pages.ts` writes a file for each
- `src/content/job-pages.ts`, `src/components/JobPage`: the page of every ready-made job; `build/previews.ts` draws the picture people see when they get a link
- `src/components/FloorSix`: what every page shares; `src/components/Workspace`: the part where the team works, with its texts in `src/content/workspace.ts`
- `src/team/director/`: runs a job and moves the people; `src/team/crew.ts` is what does the thinking
- `src/components/Guide`, `src/components/Flow`: the step by step explanation and the live map
- `src/components/Bill`, `src/team/cost.ts`: what every agent costs, with the price list of each maker
- `src/server/start.ts`: the small program made by `npm run build:app`
- `src/server/engines.ts`: how the server talks to each maker; `src/server/check.ts` checks the answers of those that only promise JSON
- `src/components/Enough`, `src/team/schedule.ts`: one agent or a team, as arithmetic
- `src/components/PlanYourOwn`, `src/team/own.ts`: plan a job yourself, with advice
- `src/team/files`, `src/components/Files`: reads your own files in the browser
- `src/team/staff.ts`, `src/components/Staff`: the six, and the people you add
- `src/components/Replay`, `src/team/film.ts`: a finished run, played again
- `src/components/Backup`, `src/team/backup.ts`: everything the browser keeps, as one file
- `build/offline.ts`, `src/lib/worker.ts`: opening the page without a network
- `src/team/share.ts`, `src/components/PlanCard`: a plan as a link, and what the link opens
- `src/team/library`: the prepared material for everyday jobs, and how a request is matched to it
- `src/components/TakeHome`, `src/components/History`, `src/team/past.ts`: taking a result along, and the jobs you did
- `src/components/Checker`, `src/content/checker.ts`: the checking game
- `src/content/lesson.ts`: every explanation, in English and Vietnamese

`npm test` checks the arithmetic, the advice, a full scripted run, and real runs against a stand-in for the APIs, including what happens when they fail. `npm run test:browser` plays the main ways through the page in Chromium, Firefox and WebKit, in three sizes, and checks it with axe; run `npm run build` and `npx playwright install` first. `cargo test` in `server/` checks the Rust part. What comes next is in `TODO.md`, and how to help in [CONTRIBUTING.md](../CONTRIBUTING.md).

Every box on the page has a class of its own, first in its `className` and named after its file: `workspace-strip` is in `Workspace.tsx`. One dash between words, never `--` or `__`. `npm test` checks it.
