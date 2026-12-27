# Floor Six

**Watch six AI agents split a job. Then find out if you needed six.**

[**Try it in your browser**](https://mrchaosdev.github.io/floor-six/). No key, no sign-up.

![Six agents in a pixel art office split a job, work side by side, check each other and hand over one result](docs/images/demo.gif)

Most agent tools show you the answer. Floor Six shows you the work:

- **See who knows what.** Every agent gets only its own slip. Click one to see what it was given, what it cannot see and what it hands over.
- **Watch mistakes get caught.** The poster says Sunday, the checker sends it back. Send the checker home and see what slips through.
- **Find out when one agent is enough.** Change the number of parts and agents, and compare the time.
- **Plan a job yourself.** Get advice on your split, let the team run it, then copy it as a prompt.
- **Share your plan as a link.** Your friend sees who does what and can watch it run. The plan is inside the link, so nothing is uploaded.
- **Count the money.** Tokens and cost for every agent, step and maker.

In English and Vietnamese, with three looks: an office, the yard of [Phú Ông](https://mrchaosdev.github.io/floor-six/?look=farm), and [three in the morning](https://mrchaosdev.github.io/floor-six/?look=night).

The page plays a scripted demo, and its costs are estimates. Run it yourself to put real Claude, GPT and Gemini models to work. That part is new: so far it has been tested against a stand-in for the three APIs, not the real ones.

## Run it yourself

```bash
npm install
npm run dev
```

For a version without the development tools, about 2.4 MB in all and with nothing else to install, run `npm run build:app` and then `node app/start.js`. It needs Node 22 or newer, only answers your own computer, and opens the page by itself. The models run at their makers, so the number of agents hardly matters to your computer.

## Live AI

Without credentials the page plays a scripted demo. To let real models do the work, connect at least one maker, then restart. For Claude, sign in or set a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Keys can also go in `.env.local` as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` and `GEMINI_API_KEY`. They stay on the server. Or paste them into the form on the page: they are kept in that tab only. With more than one maker connected, pick a model for each agent; every agent sends its material to the company that makes its model.

Your own data: add an address in the same form, or in `ownSources` in `src/server/server.ts`. Other models or a gateway: `FLOOR_SIX_HAIKU`, `FLOOR_SIX_SONNET`, `FLOOR_SIX_OPUS` and `ANTHROPIC_BASE_URL`; for the others `FLOOR_SIX_GPT_SMALL`, `_MEDIUM`, `_LARGE` and `FLOOR_SIX_GEMINI_SMALL`, `_MEDIUM`, `_LARGE`. Add the price of a new model in `src/team/cost.ts`, or the page says it does not know it. The list was last checked on 27 December 2026.

When a call fails, only that part waits. It tries the same maker again after 2 and 6 seconds, then the other makers that are connected, then again after half a minute and at growing intervals. A new key, another model or **Try now** gets it going at once. Every try is on the bill. A request that a maker declines is not taken to another one. Change the times with `patience` and `later` in `src/team/director.ts`. Reloading the page still loses the job.

`npm run dev` and `npm run preview` answer `/api/floor-six` themselves. A static host does not: there, run `handle` from `src/server/server.ts` as a server function at the same address, behind your own sign-in. To use other agents, write your own `Crew` (see `src/team/crew.ts`).

## The code

Start in `src/App.tsx`. Colours, corners and speeds are in `src/styles/tokens.css`.

```
src/
  components/   one folder per component, with an index.ts to import it from
  team/         the agents: who they are, their jobs, what they hand over and what it costs
  server/       the server half, with the keys
  scene/        the drawings of the room, the yard and the night
  content/      every text on the page, and the three looks
  lib/          small helpers
  styles/       tokens, animations and global CSS
test/           the checks, and a stand-in for the three APIs
```

Parts that only one component uses live in its folder, such as `components/Terminal/Chat.tsx`. Import a component from its folder: `@/components/Terminal`.

- `src/components/FloorSix`: the page
- `src/team/director.ts`: runs a job and moves the people; `src/team/crew.ts` is what does the thinking
- `src/components/Guide`, `src/components/Flow`: the step by step explanation and the live map
- `src/components/Bill`, `src/team/cost.ts`: what every agent costs, with the price list of each maker
- `src/server/start.ts`: the small program made by `npm run build:app`
- `src/server/engines.ts`: how the server talks to Claude, GPT and Gemini
- `src/components/Enough`, `src/team/schedule.ts`: one agent or a team, as arithmetic
- `src/components/PlanYourOwn`, `src/team/own.ts`: plan a job yourself, with advice
- `src/team/share.ts`, `src/components/PlanCard`: a plan as a link, and what the link opens
- `src/content/lesson.ts`: every explanation, in English and Vietnamese

`npm test` checks the arithmetic, the advice, a full scripted run, and real runs against a stand-in for the three APIs, including what happens when they fail. What comes next is in `TODO.md`.

## License

[MIT](LICENSE). The people and rooms are drawn by [Kenney](https://kenney.nl) and are CC0.
