# Floor Six

**Watch six AI agents split a job. Then find out if you needed six.**

[**Try it in your browser**](https://mrchaosdev.github.io/floor-six/). No key, no sign-up. [Tiếng Việt](README.vi.md)

![Six agents in a pixel art office split a job, work side by side, send a poster back because of a wrong day, and hand over one result](docs/images/demo.gif)

Most agent tools show you the answer. Floor Six shows you the work.

- **See who knows what.** Every agent gets only its own slip. Click one to see what it was given and what it cannot see.
- **Watch mistakes get caught.** The poster says Sunday, the checker sends it back. Send the checker home and see what slips through.
- **Learn it in seven short lessons.** One of them is about when one agent is enough.
- **Plan a job yourself.** Get advice on your split, add two people of your own, share the plan as a link.
- **Take the result home.** Print it, or save it as Word, Excel or a calendar file. Or copy a prompt that makes any free AI chat work the same way.
- **Watch it again.** Drag through a finished run and stop where something was sent back.

There are [25 ready-made jobs](https://mrchaosdev.github.io/floor-six/jobs/), from a birthday to a budget. Type your own numbers and they are worked out again. No AI writes these, and the page says so.

It works in English and Vietnamese, on a phone, and without a network after the first visit. Everything you do stays in your browser.

## With real AI

Run it yourself to put real models to work. You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Then open "Your API" and connect Claude, GPT, Gemini, DeepSeek, GLM, or anything that talks like OpenAI, such as [Ollama](https://ollama.com). Add your own files, and set the most a job may cost. How it works and where your key goes: [docs/live-ai.md](docs/live-ai.md).

This part is new. It has run with a real Ollama model, and with the real Gemini on a free key. The other APIs have so far only been tested against a stand-in.

## 3AM, for people who write code

![3AM plays its demo job: a plan with prices, three agents each on a copy, a check, five changed files read and committed](docs/images/3am.gif)

A desk for a small code project: files, editor, terminal, tests, git and the team, all on one screen. [On the web](https://mrchaosdev.github.io/floor-six/?look=night) it plays a recording. On your own computer it does real work, on a practice copy. You also need git and [Rust](https://rustup.rs) 1.96:

```bash
npm run 3am:try   # a whole job with prepared answers: no key, no cost
npm run 3am       # the real thing
```

**It is not ready for your own code.** Nobody from outside has checked its sandbox yet, so jobs only run on practice copies. [Every step](docs/3am.md), [what is blocked](docs/dev-sandbox.md), [compared with VS Code](docs/compare.md).

## Help out

[CONTRIBUTING.md](CONTRIBUTING.md) shows how to add a job, a look or a language, and [small tasks](docs/small-tasks.md) are open. How the code is laid out: [docs/code.md](docs/code.md). What comes next: [TODO.md](TODO.md).

## License

[MIT](LICENSE). The people and rooms are drawn by [Kenney](https://kenney.nl), CC0. The file icons in 3AM are [Catppuccin Perfect Icons](https://github.com/thang-nm/Catppuccin-Perfect-Icons) by thang-nm and [Catppuccin](https://github.com/catppuccin/vscode-icons), MIT, with their licence in `src/dev/icons.json`. The fonts have the SIL Open Font License, in `public/fonts`.
