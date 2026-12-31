# 3AM next to VS Code

Measured on 31 December 2026, on one computer with Windows 11, with the same project and the same open file on both sides. Both started with empty settings and in turns, were left alone for 60 seconds, and then measured. Each number is the middle one of its rounds. 3AM made this comparison, so please do not take our word for it: how to repeat it is below.

## What was measured

| | 3AM | VS Code 1.151.1 | Better |
|---|---|---|---|
| Memory, small project | 208 MB | 688 MB | 3AM |
| Memory, 20,000 files | 201 MB | 679 MB | 3AM |
| Time to open, small project | 2.7 s | 2.6 s | about the same |
| Time to open, 20,000 files | 2.4 s | 2.7 s | about the same |
| Work while idle, small project, of one core | 7.3% | 5.3% | VS Code |
| Work while idle, 20,000 files, of one core | 2.9% | 2.6% | about the same |

Five rounds for the small project, three for the large one. The numbers for idle work jump a lot: from 1.7% to 9.5% between rounds with the small project. The computer was quieter for the large one.

- Memory is the private part of every program that each side started. For 3AM that includes a browser started only for it, and a terminal that was open.
- VS Code had no extensions and no open terminal. Extensions need more; how much was not measured.

## Where VS Code is ahead

- It has a debugger. 3AM has none.
- It has extensions for nearly everything. 3AM has none, and understands TypeScript, JavaScript, Rust and Python only when their language server is already on the computer.
- It has been used by many people for years. 3AM has no release yet, and nobody from outside has checked how well it locks agents in. That is why its agents work on practice copies only.

## Not measured

- Cursor and Antigravity. They were not on that computer, so nothing is said about them here.
- macOS and Linux.
- Many hours in a row. 30 minutes were, and 3AM kept its size.
- How good the work of a team is with real models. [eval/](../eval/README.md) is made for that and has not been run with one.

## Do it yourself

On Windows, with VS Code and Edge installed, after `npm install`:

```bash
npm run build
cd server && cargo build --release && cd ..
node build/measure.mjs --project <folder> --file <a file in it> --rounds 5 --settle 60
```

If your build folder for Rust is somewhere else, add `--server <path to floor-server.exe>`. Close what you do not need, build nothing meanwhile, and do not compare with numbers from another computer. Other numbers than ours are welcome as an issue, above all when 3AM looks worse in them.

More numbers, in Vietnamese: [dev-speed.md](dev-speed.md).
