# 3AM on your computer

Tiếng Việt: [cai-3am.md](cai-3am.md)

3AM is a desk for a small code project: files, editor, terminal, git and a team of agents. It opens in your browser and only answers your own computer.

**What it cannot do yet:** agents only work on practice copies of a small sample project, not on your own code. What keeps them in their folder has not been checked by an outsider yet. Files, editor, terminal and git work in any folder.

## With the program

1. Download the file for your system from [Releases](https://github.com/mrchaosdev/floor-six/releases). When there is no release yet, take the way with the code below.
   - **Windows:** `...-setup.exe` puts 3AM into your account and the start menu, without the password of an administrator. The `.zip` is the same without installing: unpack it anywhere.
   - **macOS and Linux:** unpack the `.tar.gz`. Start `3am` right there, or run `./install.sh` to have it as a command, and on Linux in the menu.
2. Start `3am`. A window with text opens, and then the page in your browser. 3AM runs as long as that window is open.
3. The program is not signed yet. Windows says that it does not know it: **More info**, then **Run anyway**. macOS refuses the first time: **System Settings**, **Privacy & Security**, **Open Anyway**. Only do this with a file from the page above. The `.sha256` next to it shows whether it arrived whole. `busybox-w32-...-source` is the source of a tool inside the Windows version, and 3AM does not need it.

You need [git](https://git-scm.com/downloads), and [Node.js](https://nodejs.org) for the tests of the practice project.

**To remove it:** close 3AM first.

- Windows: **Settings**, **Apps**, 3AM, **Uninstall**. It asks whether your jobs, team and remembered keys go as well.
- macOS and Linux: `~/.local/share/3am/install.sh --remove`, with `--all` to take jobs, team and remembered keys along.
- Never installed: `3am --leave --yes` takes away what it keeps, then delete the program.

Jobs and practice copies go to the bin of the computer. Your own projects are never touched. Settings of the page, such as colors, are in your browser and go with its site data for `127.0.0.1`.

## With the code

You need git, Node.js 22 or newer, and [Rust](https://rustup.rs) 1.96 or newer.

```bash
git clone https://github.com/mrchaosdev/floor-six
cd floor-six
npm run 3am:try
```

`3am:try` plays a whole job with prepared answers: no key and no cost. `npm run 3am` starts the real thing. The first start builds everything and takes some minutes. `npm run 3am:pack` makes the same files as in Releases.

## Connect an AI

On the first page, or later under **Settings**:

- **Claude**, with a key from [platform.claude.com](https://platform.claude.com/keys/api-keys).
- **Your own address**: any API that speaks the Chat Completions of OpenAI. Type the address up to `/v1`, the key, and press **Get its models**. When it has no such list, type the names. The field knows the addresses of OpenAI, Gemini, DeepSeek and GLM. For Gemini it is `https://generativelanguage.googleapis.com/v1beta/openai`, and the prices of its usual models are filled in; compare them with the maker's own page.

You can connect both and choose a model for each agent. **Try it** asks one short question and tells you whether the model can use tools. One that cannot is of no use to an agent.

Write the price of your models, in dollars for a million tokens, 0 when it is free. Without a price a job with a money limit does not start with that model.

The key is only in memory, so you type it again after each start, and the commands of agents cannot reach it. You can let it be remembered in the Credential Manager of Windows, the keychain of macOS or, on Linux, the keyring that `secret-tool` writes to. **On a Windows where only the weaker lock works, a test or script that an agent runs could read it there** (tried; with the strong lock it could not), so give such a key a low limit at its maker. It is never in a file of 3AM. What the agents read is sent to the address you connected.

## The office, with a real AI

The office and the yard of Phú Ông, at the top right, are for letters, tables and plans instead of code. They work with a real AI from the same program: press **Your API** there and paste a key of Claude, GPT, Gemini, DeepSeek or GLM, or your own address. Three things to know:

- This key is apart from the one of 3AM. It stays in the tab and is gone when you close it.
- The limit for a day that you set in 3AM does not count the office. The office shows its own cost, and you approve the plan before the team starts.
- When your computer already has `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` or `ZAI_API_KEY` in its settings, the office uses it. Press **Free demo** next to the job for the version without cost.

## Every day

- **Open a project:** click its folder in the list, or paste an address from GitHub to get the code into the folder you chose. A folder without git has a button for that.
- **A job for the team:** write it on the right, with `@` for a file, or take a ready-made one. You approve the plan and take the result. The five steps at the top say where the job is and whether it waits for you.
- **Say it instead of typing:** the microphone next to the button writes down what you say, and sends nothing by itself. Chrome and Edge turn speech into words on the servers of Google and Microsoft. Firefox cannot do it, so there is no button there.
- **A few lines:** choose them in a file and press `Ctrl+I`, say what should change, and take it or not. `Ctrl+Z` brings the old ones back.
- **Where a name comes from:** `Ctrl+B`, or `Ctrl` and a click. `Alt+F7` lists where it is used, and errors show while you type. For TypeScript, JavaScript, Rust and Python, with a language server that is on your computer; 3AM tells you how to get one. It asks before the first use in a project, because such a program may run parts of the code it reads.
- **A commit:** under Git, tick whole files, or open one and add only some parts of it.
- **The rules of your project:** write them into `AGENTS.md` in its top folder. The team reads it before every job.
- **The record:** under Papers of the job, copy everything as Markdown for a pull request.
- **Watch it again:** a finished job plays like a film, at up to 16 times the speed. Press a red mark to see what was sent back, and why.
- **Only work:** the farm, the whip and all other play go away with one switch, under Settings, Fun, or with `Ctrl+K`.
- **A new version:** Settings, 3AM, **Look now**. You can also let it look once a day; that is off until you turn it on. It asks GitHub for a version number, which sees the address of your computer as with any visit, and nothing is installed by itself.

`Ctrl+K` finds every command and file. Agents and `Ctrl+I` only work on practice copies for now.

## Where things are

| System | Data folder |
|---|---|
| Windows | `%LOCALAPPDATA%\Floor Six` |
| macOS | `~/Library/Application Support/Floor Six` |
| Linux | `~/.local/share/floor-six` |

Jobs, practice copies, your team and a log are in there. `3am --help` shows the options, such as another port.
