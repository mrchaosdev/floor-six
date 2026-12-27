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
- `src/Bill.tsx`, `src/cost.ts`: what every agent costs, with the price list of each maker
- `src/engines.ts`: how the server talks to Claude, GPT and Gemini
- `src/Enough.tsx`, `src/schedule.ts`: one agent or a team, as arithmetic
- `src/Plan.tsx`, `src/own.ts`: plan a job yourself, with advice
- `src/lesson.ts`: every explanation, in English and Vietnamese

`npm test` checks the arithmetic, the advice, a full scripted run, and real runs against a stand-in for the three APIs, including what happens when they fail. What comes next is in `docs/PLAN.md`.

## Live AI

Without credentials the page plays a scripted demo. To let real models do the work, connect at least one maker, then restart. For Claude, sign in or set a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Keys can also go in `.env.local` as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` and `GEMINI_API_KEY`. They stay on the server. Or paste them into the form on the page: they are kept in that tab only. With more than one maker connected, pick a model for each agent; every agent sends its material to the company that makes its model.

Your own data: add an address in the same form, or in `ownSources` in `src/server.ts`. Other models or a gateway: `FLOOR_SIX_HAIKU`, `FLOOR_SIX_SONNET`, `FLOOR_SIX_OPUS` and `ANTHROPIC_BASE_URL`; for the others `FLOOR_SIX_GPT_SMALL`, `_MEDIUM`, `_LARGE` and `FLOOR_SIX_GEMINI_SMALL`, `_MEDIUM`, `_LARGE`. Add the price of a new model in `src/cost.ts`, or the page says it does not know it. The list was last checked on 27 December 2026.

When a call fails, only that part waits. It tries the same maker again after 2 and 6 seconds, then the other makers that are connected, then again after half a minute and at growing intervals. A new key, another model or **Try now** gets it going at once. Every try is on the bill. A request that a maker declines is not taken to another one. Change the times with `patience` and `later` in `src/director.ts`. Reloading the page still loses the job.

`npm run dev` and `npm run preview` answer `/api/floor-six` themselves. A static host does not: there, run `handle` from `src/server.ts` as a server function at the same address, behind your own sign-in. To use other agents, write your own `Crew` (see `crew.ts`).
