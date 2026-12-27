# Floor Six

```bash
npm install
npm run dev
```

A page that shows how a team of AI agents works: watch six of them split a job, see what each one knows, find out when one agent is enough, and plan a job yourself.

Start in `src/App.tsx`. Colours, corners and speeds are in `src/styles/tokens.css`.

- `src/FloorSix.tsx`: the page
- `src/director.ts`: runs a job and moves the people; `src/crew.ts` is what does the thinking
- `src/Guide.tsx`, `src/Flow.tsx`: the step by step explanation and the live map
- `src/Enough.tsx`, `src/schedule.ts`: one agent or a team, as arithmetic
- `src/Plan.tsx`, `src/own.ts`: plan a job yourself, with advice
- `src/lesson.ts`: every explanation, in English and Vietnamese

`npm test` checks the arithmetic, the advice and a full scripted run. What comes next is in `docs/PLAN.md`.

## Live AI

Without credentials the page plays a scripted demo. To let Claude do the work, sign in or set a key, then restart:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

A key can also go in `.env.local` as `ANTHROPIC_API_KEY=...`. It stays on the server. Or paste one into the form on the page: it is kept in that tab only.

Your own data: add an address in the same form, or in `ownSources` in `src/server.ts`. Other models or a gateway: `FLOOR_SIX_HAIKU`, `FLOOR_SIX_SONNET`, `FLOOR_SIX_OPUS` and `ANTHROPIC_BASE_URL`.

`npm run dev` and `npm run preview` answer `/api/floor-six` themselves. A static host does not: there, run `handle` from `src/server.ts` as a server function at the same address, behind your own sign-in. To use other agents, write your own `Crew` (see `crew.ts`).
