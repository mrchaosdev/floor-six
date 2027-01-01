# Real AI in the office

How to connect it, what goes where, and what happens when a call fails. Step by step in Vietnamese, with Claude, Muse and Ollama: [docs/ket-noi-ai.md](ket-noi-ai.md).

Without credentials the page plays a scripted demo. To let real models do the work, connect at least one maker, then restart. For Claude, sign in or set a key:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Keys can also go in `.env.local` as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` and `ZAI_API_KEY` (GLM). They stay on the server. Or paste them into the form on the page: they are kept in that tab only. With more than one maker connected, pick a model for each agent; every agent sends its material to the company that makes its model.

**Free, on your own computer:** start Ollama, open “Your API”, choose Other and press Ollama. Small models make more mistakes, and one computer does one or two parts at a time. An address typed into the page only works when the page runs on your own computer. On a server, use `FLOOR_SIX_OTHER_URL`, `FLOOR_SIX_OTHER_MODEL` and `FLOOR_SIX_OTHER_KEY`.

Your own data: add an address in the same form, or in `ownSources` in `src/server/server.ts`. Other models or a gateway: `FLOOR_SIX_HAIKU`, `FLOOR_SIX_SONNET`, `FLOOR_SIX_OPUS` and `ANTHROPIC_BASE_URL`; for the others `FLOOR_SIX_GPT_SMALL`, `_MEDIUM`, `_LARGE`, and the same three with `GEMINI`, `DEEPSEEK` or `GLM` in place of `GPT`. Add the price of a new model in `src/team/cost.ts`, or the page says it does not know it. The list was last checked on 1 January 2027.

When a call fails, only that part waits. It tries the same maker again after 2 and 6 seconds, then the other makers that are connected, then again after half a minute and at growing intervals. A new key, another model or **Try now** gets it going at once. Every try is on the bill. A request that a maker declines is not taken to another one. Change the times with `patience` and `later` in `src/team/director/`. Reload the page halfway and it offers to go on: finished parts are kept in that tab, the rest is made again. Keys are not kept, so connect again first. Finished jobs are under “Jobs you did”.

`npm run dev` and `npm run preview` answer `/api/floor-six` themselves. A static host does not: there, run `handle` from `src/server/server.ts` as a server function at the same address, behind your own sign-in. To use other agents, write your own `Crew` (see `src/team/crew.ts`).

## What a job may cost

Before you say yes, the page shows what the job will probably cost, as a low and a high amount. Under the price you set the most that one job may cost. When the next question would go past it, everybody stops and you are asked; nothing is sent until you say yes.

## Your own files

“Add your file” reads PDF, Word, Excel, CSV and text on your own computer, up to 20 MB and 30,000 letters. Pictures cannot be read yet. In the demo nothing leaves the page. With real AI, the words of the file go to the makers of the agents that read it, and the page says so before you start.

A part that rests on none of your files or addresses is marked “not verified”, because the agents have no internet.

## People you add

On “The team” there are two free desks. You give a name, a job, and one thing this person must never do. The lead then gives them the part that fits, and the checker holds the work against the rule.
