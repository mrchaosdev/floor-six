# Floor Six

**Watch six AI agents split a job. Then find out if you needed six.**

[**Try it in your browser**](https://mrchaosdev.github.io/floor-six/). No key, no sign-up.

![Six agents in a pixel art office split a job, work side by side, check each other and hand over one result](docs/images/demo.gif)

Most agent tools show you the answer. Floor Six shows you the work:

- **See who knows what.** Every agent gets only its own slip. Click one to see what it was given, what it cannot see and what it hands over.
- **Watch mistakes get caught.** The poster says Sunday, the checker sends it back. Send the checker home and see what slips through.
- **Do the checking yourself.** Four short drafts, some with a slip. Then take a checking prompt home.
- **Find out when one agent is enough.** Change the number of parts and agents, and compare the time.
- **Plan a job yourself.** Start from one of ten ready-made plans or from nothing, get advice on your split, then let the team run it. Keep plans and teams by name.
- **Fill it in on the page.** Names, dates and prices the team cannot know are yellow gaps. Press one and type; Enter goes to the next.
- **Take it home for free.** Print the result, paste it into a document, or copy a prompt that makes any free AI chat split, do and check your job the same way.
- **Take the file.** Word, Excel with working sums, or a calendar file, all made on your own computer.
- **Share your plan as a link.** Your friend sees who does what and can watch it run. The plan is inside the link, so nothing is uploaded.
- **Count the money.** Tokens and cost for every agent, step and maker.

Twenty-four ready-made jobs have a page of their own, in [English](https://mrchaosdev.github.io/floor-six/jobs/) and [Vietnamese](https://mrchaosdev.github.io/floor-six/viec/).

Six more pages: [work](https://mrchaosdev.github.io/floor-six/), [learn](https://mrchaosdev.github.io/floor-six/learn/), [plan](https://mrchaosdev.github.io/floor-six/plan/), [team](https://mrchaosdev.github.io/floor-six/team/), [connect](https://mrchaosdev.github.io/floor-six/connect/) and [help](https://mrchaosdev.github.io/floor-six/help/). A job goes on while you look at another one.

In English and Vietnamese, with three looks: an office, the yard of [Phú Ông](https://mrchaosdev.github.io/floor-six/?look=farm), and [three in the morning](https://mrchaosdev.github.io/floor-six/?look=night).

Type your own job and you get prepared material for it: a party, a trip, a week of meals, a CV, a budget, a hard email and eighteen more, worked out with the numbers you typed, or a worksheet for anything else. No AI writes that, and the page says so. The last fifty jobs stay in your browser.

The page plays a scripted demo, and its costs are estimates. Run it yourself to put real models to work: Claude, GPT, Gemini, DeepSeek, GLM, or any API that talks like OpenAI, such as [Ollama](https://ollama.com) on your own computer. That part is new. It has run with a real Ollama model; the paid APIs have so far been tested against a stand-in, not the real ones.

## Run it yourself

```bash
npm install
npm run dev
```

For a version without the development tools, about 2.4 MB in all and with nothing else to install, run `npm run build:app` and then `node app/start.js`. It needs Node 22 or newer, only answers your own computer, and opens the page by itself. The models run at their makers, so the number of agents hardly matters to your computer.

## 3AM, for people who write code

![3AM plays its demo job: a plan with prices, three agents each on a copy, a check, five changed files read and committed](docs/images/3am.gif)

[Three in the morning](https://mrchaosdev.github.io/floor-six/?look=night) is a desk for a small code project: files, editor, terminal, tests, git and the team, all on one screen. On the web it plays a recording. No AI works there, and nothing on your computer is touched.

On your own computer the same desk does real work on a practice copy of the small shop in `test/sample-repo`. With git, Node.js 22 and [Rust](https://rustup.rs) 1.96:

```bash
git clone https://github.com/mrchaosdev/floor-six
cd floor-six
npm run 3am:try   # a whole job with prepared answers: no key, no cost
npm run 3am       # the real thing
```

Connect Claude, or **any address that speaks the Chat Completions of OpenAI**, with your own models and prices, and choose one for each agent. `npm run 3am:pack` makes a single program with everything in it. Every step, also for people who only want to use it: [docs/3am.md](docs/3am.md), [in Vietnamese](docs/cai-3am.md).

It needs about a third of the memory of VS Code on the one computer where it was measured. The numbers, where VS Code is ahead and how to measure it yourself: [docs/compare.md](docs/compare.md).

**It is not ready for your own code.** Tests and scripts that an agent writes can only write in the agent's own folder, cannot read your home folder, and reach no network unless you say yes to a command that needs it. That holds on Windows, macOS and Linux, but nobody from outside has checked it yet, and where Windows does not allow the stronger lock, a weaker one only stops writing. Where no sandbox is available they run with your rights, and the page says so. That is why jobs only run on practice copies for now. What is blocked is listed in [docs/dev-sandbox.md](docs/dev-sandbox.md). The state of every part is in [docs/TODO-DEV.md](docs/TODO-DEV.md), the API in [docs/dev-api.md](docs/dev-api.md).

## Live AI

Step by step in Vietnamese, with Claude, Muse and Ollama: [docs/ket-noi-ai.md](docs/ket-noi-ai.md).

Without credentials the page plays a scripted demo. To let real models do the work, connect at least one maker, then restart. For Claude, sign in or set a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Keys can also go in `.env.local` as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` and `ZAI_API_KEY` (GLM). They stay on the server. Or paste them into the form on the page: they are kept in that tab only. With more than one maker connected, pick a model for each agent; every agent sends its material to the company that makes its model.

**Free, on your own computer:** start Ollama, open “Your API”, choose Other and press Ollama. Small models make more mistakes, and one computer does one or two parts at a time. An address typed into the page only works when the page runs on your own computer. On a server, use `FLOOR_SIX_OTHER_URL`, `FLOOR_SIX_OTHER_MODEL` and `FLOOR_SIX_OTHER_KEY`.

Your own data: add an address in the same form, or in `ownSources` in `src/server/server.ts`. Other models or a gateway: `FLOOR_SIX_HAIKU`, `FLOOR_SIX_SONNET`, `FLOOR_SIX_OPUS` and `ANTHROPIC_BASE_URL`; for the others `FLOOR_SIX_GPT_SMALL`, `_MEDIUM`, `_LARGE`, and the same three with `GEMINI`, `DEEPSEEK` or `GLM` in place of `GPT`. Add the price of a new model in `src/team/cost.ts`, or the page says it does not know it. The list was last checked on 27 December 2026.

When a call fails, only that part waits. It tries the same maker again after 2 and 6 seconds, then the other makers that are connected, then again after half a minute and at growing intervals. A new key, another model or **Try now** gets it going at once. Every try is on the bill. A request that a maker declines is not taken to another one. Change the times with `patience` and `later` in `src/team/director.ts`. Reload the page halfway and it offers to go on: finished parts are kept in that tab, the rest is made again. Keys are not kept, so connect again first. Finished jobs are under “Jobs you did”.

`npm run dev` and `npm run preview` answer `/api/floor-six` themselves. A static host does not: there, run `handle` from `src/server/server.ts` as a server function at the same address, behind your own sign-in. To use other agents, write your own `Crew` (see `src/team/crew.ts`).

## The code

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
- `src/team/director.ts`: runs a job and moves the people; `src/team/crew.ts` is what does the thinking
- `src/components/Guide`, `src/components/Flow`: the step by step explanation and the live map
- `src/components/Bill`, `src/team/cost.ts`: what every agent costs, with the price list of each maker
- `src/server/start.ts`: the small program made by `npm run build:app`
- `src/server/engines.ts`: how the server talks to each maker; `src/server/check.ts` checks the answers of those that only promise JSON
- `src/components/Enough`, `src/team/schedule.ts`: one agent or a team, as arithmetic
- `src/components/PlanYourOwn`, `src/team/own.ts`: plan a job yourself, with advice
- `src/team/share.ts`, `src/components/PlanCard`: a plan as a link, and what the link opens
- `src/team/library`: the prepared material for everyday jobs, and how a request is matched to it
- `src/components/TakeHome`, `src/components/History`, `src/team/past.ts`: taking a result along, and the jobs you did
- `src/components/Checker`, `src/content/checker.ts`: the checking game
- `src/content/lesson.ts`: every explanation, in English and Vietnamese

`npm test` checks the arithmetic, the advice, a full scripted run, and real runs against a stand-in for the APIs, including what happens when they fail. `cargo test` in `server/` checks the Rust part. What comes next is in `TODO.md`, and how to help in [CONTRIBUTING.md](CONTRIBUTING.md).

Every box on the page has a class of its own, first in its `className` and named after its file: `workspace-strip` is in `Workspace.tsx`. One dash between words, never `--` or `__`. `npm test` checks it.

## License

[MIT](LICENSE). The people and rooms are drawn by [Kenney](https://kenney.nl) and are CC0. The signs of files and folders in 3AM are [Catppuccin Perfect Icons](https://github.com/thang-nm/Catppuccin-Perfect-Icons) by thang-nm and [Catppuccin](https://github.com/catppuccin/vscode-icons), MIT, with their licence in `src/dev/icons.json`. The fonts in `build/fonts` and `src/fonts` have the SIL Open Font License, which lies in `public/fonts`.
