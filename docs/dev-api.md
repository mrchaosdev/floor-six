# How the developer page and the server talk

The shapes live in `server/crates/floor-core/src/wire.rs`. `src/dev/wire.ts` is made from that file, and a test complains when the two differ. Every example below is read by a test too. To change something: change `wire.rs` and this file first, then run `FLOOR_WRITE=1 cargo test -p floor-core wire`.

## Rules for every call

- The server listens on `127.0.0.1` only.
- It opens the page as `http://127.0.0.1:4777/?dev=1#token=...`. The page keeps the token in `sessionStorage`, takes it out of the address, and sends it with every call as `x-floor-six-token`. The token is new each time the server starts.
- `Host` must be `127.0.0.1` or `localhost` with the right port. `Origin`, when a browser sends one, must be the page itself. Anything else is refused before the token is looked at.
- Bodies are JSON in UTF-8, at most 16 MB. Fields without a value are `null`, never missing.
- Paths inside a project start at its folder and use `/`. A path that leads out, through `..`, a link or a junction, gets `outside`. The folder `.git` is left alone: `notAllowed`.
- Times are milliseconds since 1970, money is in dollars. An amount that is not known is `null`; nobody guesses.

A call that fails answers with a status and an `ApiError`:

```json ApiError
{"code":"changed","message":"The file changed after it was read.","detail":null}
```

| Status | Codes |
|---|---|
| 400 | `badRequest` |
| 401 | `noToken`, `badToken` |
| 403 | `foreignHost`, `foreignOrigin`, `outside`, `notAllowed` |
| 404 | `notFound` |
| 409 | `changed`, `exists`, `noGit`, `gitRefused`, `notNow` |
| 413 | `tooLarge` |
| 415 | `notText` |
| 402 | `budget` |
| 502 | `badKey`, `offline` |
| 500 | `internal` |

`204` means done, with nothing to say.

## The server

`GET /api/dev/health` gives `Health`. It is the only call that works without a token.

```json Health
{"version":"0.1.0","os":"windows","git":true,"node":true,"sandbox":{"available":true,"how":"Windows runs the commands of agents at low integrity: they can only write in their own folder and their own temporary folder. Reading files is not blocked. Neither is the network: programs are only told not to use it.","network":false}}
```

`GET /api/dev/home` gives `Home`: where our data folder is. It is not in `Health`, because that answers strangers too and the path has the name of the person in it.

```json Home
{"path":"C:\\Users\\an\\AppData\\Local\\Floor Six"}
```

`GET /api/dev/update` gives `Update`: whether a newer 3AM is published. The server asks GitHub for it, at most once a day, or at once with `?again=true`. The page only calls this when the person presses the button or has turned the daily look on. GitHub sees the address of the computer, as with every visit, and nothing else about the person or the version. Nothing is installed.

```json Update
{"latest":"0.2.0","newer":true,"page":"https://github.com/mrchaosdev/floor-six/releases"}
```

## Understanding code

Language servers that are already on the computer, for TypeScript and JavaScript, Rust, and Python. Such a program reads the whole project and may run parts of it, so everything but the first two calls gives `notAllowed` until the person said yes for this project. One is started when it is first asked, and ends after ten minutes without a question.

| Call | Sends | Gives |
|---|---|---|
| `GET /api/dev/projects/{id}/outside` | | `OutsideTools`: programs of the person that speak MCP |
| `PUT /api/dev/projects/{id}/outside` | `OutsideTools` | `204`. Counts for jobs that begin from then on |
| `POST /api/dev/projects/{id}/outside/try` | `OutsideTool` | `OutsideSkills`. Starts it once. The first time may take a minute |
| `GET /api/dev/projects/{id}/code` | | `CodeHelp` |
| `PUT /api/dev/projects/{id}/code` | `PutCodeHelp` | `204`. No also ends what runs |
| `POST /api/dev/projects/{id}/code/places` | `AskCode` | `CodePlaces`. The first answer may take a minute |
| `POST /api/dev/projects/{id}/code/check` | `CheckCode` | `CodeProblems`. Gives `notNow` when a newer text came in the meantime |

`notFound` means that there is no language server for the file, or that it ended by itself; its last words are in `detail`.

```json CodeHelp
{"on":true,"languages":[{"name":"Rust","files":["rs"],"program":null,"install":"rustup component add rust-analyzer"}]}
```

```json AskCode
{"path":"src/cart.ts","text":"import { tax } from \"./tax\";\n","line":1,"column":10,"wish":"definition"}
```

```json CodePlaces
{"places":[{"path":"src/tax.ts","line":2,"column":17,"text":"export function tax(net: number) {"}],"outside":0}
```

```json CodeProblems
{"ready":true,"problems":[{"line":2,"column":45,"text":"Argument of type 'string' is not assignable to parameter of type 'number'.","error":true}]}
```

## Projects

| Call | Sends | Gives |
|---|---|---|
| `POST /api/dev/projects` | `OpenProject` | `Project`. Opening the same folder again gives the same `id` |
| `GET /api/dev/folders?path=` | | `Folders`, the folders in one folder of this computer. Without a path: the home of the person, and `places` to begin at |
| `POST /api/dev/projects/copy` | `CopyProject` | `Project`, fetched with git and open. Only `https://`, and no name or key in the address. Gives `exists` when there is such a folder already |
| `POST /api/dev/practice` | | `Project`, a new copy of a small shop with mistakes in it. Agents only work on such copies for now |
| `GET /api/dev/practice` | | `OldCopies`: how many copies can go. The one that was open last does not count, nor one with a job that is not over or with a terminal |
| `DELETE /api/dev/practice` | | `OldCopies`, the ones that did not go. The others are in the bin of the computer, never gone for good |
| `GET /api/dev/projects` | | `Project[]`, last opened first |
| `GET /api/dev/projects/{id}/tree?path=` | | `Tree`, one folder. Follows `.gitignore`, and never shows `.git` |
| `GET /api/dev/projects/{id}/find?q=` | | `Found`, files and folders by name |
| `GET /api/dev/projects/{id}/file?path=` | | `FileText` |
| `GET /api/dev/projects/{id}/picture?path=` | | `Picture`, or `notText` when it is none that a page can show. PNG, JPEG, GIF, WebP, AVIF, BMP and ICO, by what is in the file |
| `PUT /api/dev/projects/{id}/file` | `SaveFile` | `Saved`, or `changed` when the stamp is no longer right |
| `POST /api/dev/projects/{id}/entries` | `MakeEntry` | `204` |
| `POST /api/dev/projects/{id}/entries/move` | `MoveEntry` | `204` |
| `POST /api/dev/projects/{id}/entries/trash` | `TrashEntry` | `204`. It goes to the bin of the computer, never for good |
| `GET /api/dev/projects/{id}/search?q=&regex=0&case=0&word=0` | | `Hits` |
| `GET /api/dev/projects/{id}/search/live?q=` | | The same search, told while it goes on: one `HitsPart` in every line (`application/x-ndjson`). Close the line to stop it. When it breaks off without `done`, something is missing |

```json Picture
{"kind":"image/gif","data":"R0lGODlhAQABAAAAACw="}
```

```json Folders
{"path":"C:/work","up":"C:/","folders":[{"name":"sample-repo","path":"C:/work/sample-repo","git":true}],"more":false,"places":[]}
```

```json CopyProject
{"address":"https://github.com/mrchaosdev/floor-six","into":"C:/work"}
```

```json OutsideTools
{"tools":[{"name":"github","command":"npx -y some-mcp-server","hands":["GITHUB_TOKEN"],"on":false}]}
```

```json OutsideSkills
{"skills":[{"name":"search_issues","about":"Finds issues."}]}
```

```json OldCopies
{"count":3}
```

```json OpenProject
{"path":"C:\\Users\\an\\Dự án của tôi"}
```

```json Project
{"id":"p1","name":"sample-repo","path":"C:/work/sample-repo","languages":["JavaScript"],"test":"npm test","guide":"AGENTS.md","git":{"branch":"main","dirty":2},"team":true}
```

```json Tree
{"path":"src","entries":[{"name":"cart","path":"src/cart","kind":"folder","size":0,"git":"changed"},{"name":"tax.js","path":"src/tax.js","kind":"file","size":412,"git":null}],"cut":false}
```

```json Found
{"paths":["src/tax.js","test/tax.test.js"],"folders":["src/tax"],"cut":false}
```

A file is `text`, `binary` or `tooLarge` (over 5 MB). Only text comes with its content. Lines end in `\n` on the wire; a save puts back what the file had. A file with mixed endings keeps the ending of each line that did not change. A save that would make a file larger than 5 MB gets `tooLarge`. Folders that are missing on the way to a new file are made.

```json HitsPart
{"hits":[{"path":"src/tax.js","line":1,"column":14,"length":4,"text":"export const RATE = 0.1;"}],"done":false,"cut":false}
```

```json FileText
{"path":"src/tax.js","state":"text","text":"export const RATE = 0.1;\n","stamp":"b1946ac9","size":26,"eol":"crlf","encoding":"utf8"}

{"path":"logo.png","state":"binary","text":null,"stamp":"77de68da","size":20480,"eol":"lf","encoding":"utf8"}
```

```json SaveFile
{"path":"src/tax.js","text":"export const RATE = 0.08;\n","stamp":"b1946ac9"}

{"path":"src/new.js","text":"","stamp":null}
```

```json Saved
{"path":"src/tax.js","stamp":"591785b7","size":27}
```

```json MakeEntry
{"path":"src/money","kind":"folder"}
```

```json MoveEntry
{"from":"src/tax.js","to":"src/money/tax.js"}
```

```json TrashEntry
{"path":"src/old.js"}
```

`column` and `length` count UTF-16 units, as the editor does. Lines and columns start at 1. `text` is the line, at most its first 400 characters. An expression that cannot be read gets `badRequest`, with the reason in `detail`. A search ends after 15 seconds and gives what it found by then, with `cut`.

```json Hits
{"hits":[{"path":"src/tax.js","line":1,"column":14,"length":4,"text":"export const RATE = 0.1;"}],"files":1,"cut":false}
```

## Git

All are `POST /api/dev/projects/{id}/git/{what}`, and only run when the person presses something. There is no push, no force and nothing that rewrites history.

| What | Sends | Gives |
|---|---|---|
| `status` | nothing | `GitStatus` |
| `init` | nothing | `GitStatus`. Only for a folder that has no git |
| `stage`, `unstage` | `GitPaths` | `GitStatus` |
| `part` | `GitPart` | `GitStatus` |
| `commit` | `GitCommit` | `GitStatus` |
| `who` | `GitWho` | `GitStatus`. Writes the name and the address into the settings of git, of this project or of the person |
| `switch` | `GitSwitch` | `GitStatus` |
| `log` | `GitAskLog` | `GitLog` |
| `diff` | `GitAskDiff` | `Diff` |

A folder without git answers `noGit`. When git itself refuses, its words are in `detail`. `status`, `log` and `diff` start no program that the repository names in its own settings, so a file behind such a filter may show as changed once it was touched. When the project is a folder inside a repository, only the files of that folder are shown, and a commit is refused while files outside it are staged.

```json GitStatus
{"branch":"main","branches":["main","night"],"ahead":1,"behind":0,"files":[{"path":"src/tax.js","from":null,"staged":null,"unstaged":"changed"},{"path":"src/b.js","from":"src/a.js","staged":"renamed","unstaged":null}]}
```

```json GitPaths
{"paths":["src/tax.js"]}
```

`part` moves one piece of a changed file: with `"staged":false` into the next commit, with `"staged":true` back out of it. The piece is one that `diff` gave for the same `staged`. If the file has changed since then, the answer is `changed`. The file on disk stays as it is. Files that are new, deleted or renamed only move as a whole, and so do files behind a filter that the repository itself names.

```json GitPart
{"path":"src/tax.js","staged":false,"hunk":{"oldStart":1,"oldLines":1,"newStart":1,"newLines":1,"lines":[{"kind":"del","text":"export const RATE = 0.1;","old":1,"new":null},{"kind":"add","text":"export const RATE = 0.08;","old":null,"new":1}]}}
```

```json GitCommit
{"message":"Round the tax once"}
```

```json GitWho
{"name":"Nguyễn An","email":"an@example.com","everywhere":true}
```

```json GitSwitch
{"branch":"night","create":true}
```

```json GitAskLog
{"path":"src/tax.js","limit":50}
```

```json GitLog
{"commits":[{"id":"4b5a942c","subject":"Round the tax once","author":"An","at":1798390800000}],"cut":false}
```

```json GitAskDiff
{"path":"src/tax.js","staged":false}
```

```json Diff
{"files":[{"path":"src/tax.js","from":null,"mark":"changed","binary":false,"added":1,"removed":1,"hunks":[{"oldStart":1,"oldLines":2,"newStart":1,"newLines":2,"lines":[{"kind":"del","text":"export const RATE = 0.1;","old":1,"new":null},{"kind":"add","text":"export const RATE = 0.08;","old":null,"new":1},{"kind":"same","text":"","old":2,"new":2}]}]}]}
```

## Terminals

| Call | Sends | Gives |
|---|---|---|
| `GET /api/dev/terminals` | | `Terminal[]` |
| `POST /api/dev/terminals` | `OpenTerminal` | `Terminal` |
| `DELETE /api/dev/terminals/{id}` | | `204`. Everything that was started in it ends too |
| `GET /api/dev/terminals/{id}/socket` | | A WebSocket |

A browser cannot send its own header with a WebSocket, so the token goes along as a protocol: `new WebSocket(url, ["floor-six", "token." + token])`. The server answers with `floor-six`. On connecting, the last part of what was printed is sent again. What the shell prints comes as binary, in pieces that may end halfway a character. Everything else is text: `TerminalIn` from the page, `TerminalOut` to it. A page that cannot keep up is cut off, and gets the last part when it connects again.

`shell` is `PowerShell`, `Git Bash` or `Command Prompt` on Windows, and `zsh`, `bash`, `fish` or `sh` elsewhere. One that is not there gets `badRequest`, with the ones there are in `detail`. When a shell ends, `exit` is the last message before the socket closes, and `terminalClosed` comes as an event. It is then no longer in the list.

```json OpenTerminal
{"project":"p1","shell":null,"cols":120,"rows":30}
```

```json Terminal
{"id":"t1","project":"p1","shell":"PowerShell"}
```

```json TerminalIn
{"kind":"input","text":"npm test\r"}

{"kind":"resize","cols":100,"rows":24}
```

```json TerminalOut
{"kind":"exit","code":0}
```

## Jobs

| Call | Sends | Gives |
|---|---|---|
| `POST /api/dev/jobs` | `NewJob` | `Job`. The plan follows as an event |
| `GET /api/dev/jobs` | | `Job[]`, newest first |
| `POST /api/dev/jobs/{id}/approve` | `Approve` | `204`. Until then no command runs. An older `version` gives `changed` |
| `POST /api/dev/jobs/{id}/control` | `Control` | `204` |
| `POST /api/dev/jobs/{id}/notes` | `NewNotes` | `Note[]` |
| `POST /api/dev/asks/{id}` | `AnswerAsk` | `204`, or `notNow` when it was answered already |
| `GET /api/dev/jobs/{id}/diff?agent=` | | `Diff` of one agent, or of everything put together |
| `POST /api/dev/jobs/{id}/accept` | `Accept` | `204`, or `changed` when the project moved on in the meantime |
| `POST /api/dev/jobs/{id}/undo` | | `204`, or `changed` |
| `GET /api/dev/jobs/{id}/pictures/{n}` | | `Picture`, in WebP. The one that the `shot` with this number is about |
| `POST /api/dev/jobs/{id}/checkpoints/{n}` | | `204`. Only files of this job go back. `notFound`, `notNow` or `changed` when they cannot |

Agents cannot be locked into their folder yet. Until then a job is only taken for a practice copy, and `POST /jobs` answers `notAllowed` for any other project, whatever the maker and the trust. A practice copy lies in the temporary folder of the computer or in `practice` of our data folder, is the top of a repository of its own without any remote, and has the name `corner-shop` in its `package.json`. The server makes one with `--practice` and opens it. There is no call for it.

- `POST /jobs` answers `badKey` when no model can be asked, and `notNow` when as many jobs are going on as the `Pace` allows.
- `approve` puts the plan in order first: parts that touch the same file go one after the other, and the check comes last. When that or the person changed something, the plan comes again as an event with the next `version`. A plan from which the check was removed is carried out without anybody checking.
- `control` for `hai` is for the whole job, because nothing goes on without the lead. When only the checker is stopped, the rest goes on unchecked, and the summary says so. After the server was restarted a busy job is `paused`; `resume` goes on, and parts that were put together already are not done again.
- `notes` for `hai` about a plan that waits for a yes give a new plan. Notes for a coder are read before its next step. Any other note is answered at once with `changed: false`.
- A part that was sent back twice and is still not right becomes an `ask`: `once` takes it as it is, `no` leaves it out. Its `command` is then a sentence, not a command.
- A `merge` with `conflict` and no `conflicts` means that the tests passed before and failed with this part. The part goes back to its agent. The same goes when tests fail with it that did not fail before; those that failed already are named in the summary, and so are tests that were taken away.
- A `checkpoint` comes before an agent changes a file, and before a command that did change some. Going back to number `n` undoes that change and everything the same agent did after it. While the agent works, its files go back, `files` comes again and the agent is told. When the job is `ready`, the change is taken out of what was put together, and a `summary` with the next `version` says so; the tests are not run again. It is `notNow` in between, or while the agent is in the middle of a step, and `changed` when later work of another agent builds on it. The project itself is never touched.
- An agent that was stopped stays away, also after a restart of the server: `resume` for it is `notNow`. So is `resume` for one agent while the whole job is paused. Notes that nobody answered yet survive a restart.
- What goes to a model is searched for keys first. They are replaced by `[hidden: looks like a key]`. An edit, a new file or a command with such a sign in it is refused, so the sign never gets into a file. This is a net and not a wall: a command that prints a key in pieces, or written in another way, gets it through.
- `accept` works in the state `ready` only, and `undo` in `accepted`. After `undo` the job is `ready` again.
- Rules for commands may stand in `rules/{project id}.json` of our data folder, and in `.floor-six/rules.json` of the project. Both have lists of the first words of commands: `run`, `ask` and `never`. The one of the project can only make it stricter, so its `run` is not used. The first one may also have a list `show`: paths of files with keys in them that agents may read as they are.
- `GET /projects/{id}/rules` gives the ones of our data folder as `ProjectRules`, and `PUT` with `PutRules` writes them and gives `204`. They count for jobs that begin from then on. A `test` there takes the place of the command that was found, also in `Project`, and runs without asking; `null` goes back to the one that was found. Rules that cannot be read are an error, because they may have been meant to forbid something. The card that asks for a yes can add one of these rules too.
- `guide` of a `Project` is its `AGENTS.md`, or else its `CLAUDE.md`. The lead, everybody who writes and the checker get it with their first message, up to 20 000 letters, read from the project and not from the copy of an agent. It stands there as data of the project: they are told to follow it about code and that it gives no permission. What may run is up to the rules, whatever the file says.
- `GET /pace` gives the `Pace` and `PUT` sets it, with `204`: how many agents write at the same time in one job, and how many jobs go on, both from 1 to 6. It is 3 and 3 until somebody changes it, and stays in `pace.json` of our data folder.

```json ProjectRules
{"test":null,"found":"npm test","run":["npm run lint"],"ask":["npm install"],"never":["docker"],"show":[]}
```

```json PutRules
{"test":"node --test","run":["npm run lint"],"ask":[],"never":[],"show":["config/.env.test"]}
```

```json Pace
{"agents":3,"jobs":3}
```

```json NewJob
{"project":"p1","text":"The total is wrong when two coupons are used. Fix it and add a test.","budget":0.5,"trust":"askSome","files":["src/cart.js"]}
```

```json Job
{"id":"j1","project":"p1","text":"Fix the total","state":"approval","trust":"askSome","budget":0.5,"spend":{"input":5200,"cached":1000,"output":640,"usd":0.031},"created":1798390800000}
```

```json Approve
{"plan":{"version":1,"why":"Two parts touch different files, so they run side by side.","parts":[{"id":"a","title":"Fix the coupons","brief":"Apply each coupon to what is left.","agent":"teo","files":["src/cart.js"],"after":[],"done":"npm test is green","estimate":0.04},{"id":"b","title":"Check it","brief":"Run the tests and read the change.","agent":"bom","files":[],"after":["a"],"done":"Every case has a test","estimate":null}]}}
```

```json Control
{"action":"stop","agent":"teo"}

{"action":"pause","agent":null}
```

```json NewNotes
{"notes":[{"agent":"teo","paper":"diff","version":2,"path":"src/cart.js","line":14,"quote":"  return total;","text":"Round here, not in the loop."}]}
```

```json Note
{"id":"n1","note":{"agent":"teo","paper":"plan","version":1,"path":null,"line":null,"quote":null,"text":"Leave the tax alone."},"reply":{"changed":true,"text":"Left out.","version":2}}
```

```json AnswerAsk
{"answer":"once"}
```

```json Accept
{"files":["src/cart.js"]}

{"files":null}
```

## The team

`GET /api/dev/crew` gives the `Crew`: who is in the team, the skills there are, and the models that can be chosen. `PUT /api/dev/crew` with `PutCrew` sets everybody at once and gives the `Crew` as it is then. It is kept in `crew.json` of our data folder.

- One lead with the id `hai`, one checker with the id `bom`, and one to six who write code. Their ids are small letters, digits and `-`. No more than three work at the same time, however many there are.
- It counts for the next job, and for one of which the plan still waits for a yes. After that a job keeps the team it began with. `approve` is refused when a part belongs to somebody who is gone.
- The words of a skill go behind the usual words of whoever carries it, with every question. They do not change what an agent may do: commands go through the same rules. Without a skill the words are exactly the usual ones.
- A skill with `from` `home` is a folder with a `SKILL.md` in `~/.claude/skills`. It is only read, and programs in that folder are not run. When one is gone that somebody carries, `POST /jobs` and `approve` answer `badRequest`. Skills in the project are not looked for: a stranger may have written them.

```json Crew
{"mates":[{"id":"hai","name":"Anh Hai","role":"lead","model":"claude-opus-5-6","skills":[]},{"id":"teo","name":"Tèo","role":"coder","model":"claude-sonnet-5-6","skills":["cause"]},{"id":"bom","name":"Bờm","role":"checker","model":"claude-sonnet-5-6","skills":[]}],"skills":[{"id":"cause","name":"Fix the cause","about":"For repairs.","text":"Find out why it goes wrong before you change anything.","from":"own"}],"models":[{"name":"claude-sonnet-5-6","maker":"claude","price":{"input":2.0,"output":10.0,"cached":0.1}},{"name":"our-model","maker":"own","price":null}]}
```

```json PutCrew
{"mates":[{"id":"hai","name":"Anh Hai","role":"lead","model":"claude-opus-5-6","skills":[]},{"id":"teo","name":"Tèo","role":"coder","model":"claude-haiku-5-5","skills":[]},{"id":"bom","name":"Bờm","role":"checker","model":"claude-sonnet-5-6","skills":[]}],"skills":[]}
```

## Money

`GET /api/dev/limit` gives the `DayLimit`, and `PUT /api/dev/limit` with `PutLimit` sets it and gives `204`. It counts for all jobs of the last 24 hours together, and `null` takes it away. The `budget` of a job counts for that job alone.

- When one of the two is reached, no model is asked again: a job that is going on gets a `trouble` with `budget`, and `POST /jobs`, `approve` and `resume` answer `budget` when it is the one of the day.
- What an answer costs is only known when it is there. So the answers that are being written at that moment, up to six in each job, can still go a little over the limit.
- With a limit, a model without a known price is not asked at all; the person can write one, see Makers. Without one it is, and `usd` is then `null`.

```json PutLimit
{"usd":5.0}

{"usd":null}
```

```json DayLimit
{"usd":5.0,"spend":{"input":5200,"cached":1000,"output":640,"usd":0.031}}
```

## A few lines at once

`POST /api/dev/projects/{id}/change` with `ChangeLines` asks the model of the first coder in the team one question and gives `ChangedLines`. Nothing is written: the page shows the new lines next to the old ones, and only the person puts them into the file. It works on practice copies only, like a job, and counts for the limit of the day. Whoever hangs up stops it. Lines with a key in them, and files that hold keys, give `notAllowed`.

```json ChangeLines
{"path":"src/tax.js","text":"export const RATE = 0.1;\n","from":1,"to":1,"wish":"The rate is 8 percent"}
```

```json ChangedLines
{"text":"export const RATE = 0.08;","said":"","model":"our-model","spend":{"input":420,"cached":0,"output":30,"usd":0.002}}
```

## Makers

Who thinks for the agents. Two can be connected at the same time: Claude with a key, and one address of the person that speaks the Chat Completions of OpenAI. Every agent has a model of one of them, and the question goes to whoever has that model.

- `GET /api/dev/makers` gives `Makers`. Every call below that changes something gives the new one as well. No call gives a key back.
- `PUT /api/dev/makers/claude` with `PutKey`, and `DELETE`.
- `PUT /api/dev/makers/own` with `PutOwn`, and `DELETE`. The address goes up to and without `/chat/completions` and begins with `https://`, or with `http://` on this computer. Without a `key` the one from before stays, but only for the same address: a key never goes to an address it was not given for. An empty one means that none is needed.
- `POST /api/dev/makers/own/models` with `LookOwn` asks the address for its models and gives `OwnModel[]`. It costs nothing. `notFound` means that the address has no such list, and the names have to be typed.
- `POST /api/dev/makers/try` with `TryModel` asks one short question and gives `Tried`. It costs a little, so only a person starts it. A model without `tools` can talk but not work.
- With `keep` a key goes to the place of the system for passwords, whose name is in `safe`: the Credential Manager of Windows or the keychain of macOS. Without it the key is only in the memory of the server and gone when that ends. It is never in a file of ours. On Windows that place is open to every program of the person, also to the commands of agents at low integrity (tried), so the page does not keep a key unless it is asked to. On Linux there is no `safe` yet, and `keep` gives `notAllowed`.
- The address, the models and their prices are kept in `own.json` of our data folder. When the key is lost, `ready` is false.
- A price is what the person typed, in dollars for a million tokens, and 0 is a price too. `null` means that nobody knows it. When an address does not say how many tokens it used, they are guessed from the length of the text, rather too many than too few.
- A server that plays a script says so in `script` and takes no key: `notAllowed`.

```json Makers
{"safe":"Windows Credential Manager","script":false,"claude":"none","own":{"address":"https://api.example.com/v1","ready":true,"key":"safe","models":[{"name":"glm-5.3","price":{"input":1.0,"output":4.0,"cached":0.2}},{"name":"our-model","price":null}]}}
```

```json PutKey
{"key":"not-a-real-key","keep":true}
```

```json PutOwn
{"address":"https://api.example.com/v1","key":null,"keep":true,"models":[{"name":"our-model","price":{"input":0.0,"output":0.0,"cached":0.0}}]}
```

```json LookOwn
{"address":"https://api.example.com/v1","key":"not-a-real-key"}
```

```json TryModel
{"model":"our-model"}
```

```json Tried
{"tools":true,"spend":{"input":180,"cached":0,"output":20,"usd":0.0}}
```

## The office

`/api/floor-six` is the server half of the other two looks, and not a part of the developer mode: it answers as `src/server/server.ts` does, and `src/team/live.ts` is the page side. In 3AM it needs the token like every other address. With prepared answers it says `notAllowed`.

Two programs do the same here, so whoever changes one changes the other. `test/office-both.mjs` sends more than 300 questions to both and compares what leaves for the makers and what comes back.

Not the same: the sign-in of `ant auth login`, a file `.env.local`, and a date in `retry-after` are only understood by the one for Node.

## Events

`GET /api/dev/events?after=0` is a stream of server-sent events. Read it with `fetch`, because `EventSource` cannot send the token. Each message has the `seq` as its `id` and an `Event` as its `data`; a line with only `:` comes every 15 seconds to show that the line is open. `after` is the last `seq` you have. The state of the page is what you get by playing the events in order, so a page that comes back asks for what it missed and is right again.

- `hello` comes first on every connection, with `seq` 0. When `run` is not the one you had, or `latest` is lower than your last `seq`, the server was restarted: forget everything and connect with `after=0`. The events of the last 20 jobs are told again after a restart, with the times they had.
- `gap` also has `seq` 0. It means that the events after yours are no longer all kept: forget everything, what follows is a fresh start.
- `job`, `agent`, `plan`, `run`, `note` and `step` carry the whole thing. A later one with the same `id` (a step: the same agent and `n`) replaces the earlier one. `output` is added to what its run already printed.
- `disk` tells of every file that changes in an open project, whoever changes it: this page, an editor, a build, git in a terminal. What git ignores is left out. Many changes at once become a few events; with `all` there were too many to name, so read again whatever is on the screen. A save by the page may be told twice.
- `project` comes again when the branch or the index of git changed, also from outside, and when the result of a job went into the files or out again. The marks in the tree are then different.
- A page that is too slow is cut off, and comes back with `after`. It never holds up an agent.

```json Event
{"seq":0,"at":1798390800000,"job":null,"agent":null,"body":{"kind":"hello","run":"r7f3","latest":42}}

{"seq":0,"at":1798390800000,"job":null,"agent":null,"body":{"kind":"gap","oldest":900}}

{"seq":1,"at":1798390800000,"job":null,"agent":null,"body":{"kind":"project","project":{"id":"p1","name":"sample-repo","path":"C:/work/sample-repo","languages":["JavaScript"],"test":null,"guide":null,"git":null,"team":false}}}

{"seq":2,"at":1798390800000,"job":null,"agent":null,"body":{"kind":"disk","project":"p1","paths":["src/tax.js"],"all":false}}

{"seq":3,"at":1798390800000,"job":null,"agent":null,"body":{"kind":"terminalClosed","id":"t1"}}

{"seq":4,"at":1798390800000,"job":"j1","agent":null,"body":{"kind":"job","job":{"id":"j1","project":"p1","text":"Fix the total","state":"planning","trust":"askSome","budget":null,"spend":{"input":0,"cached":0,"output":0,"usd":0.0},"created":1798390800000}}}

{"seq":5,"at":1798390800000,"job":"j1","agent":null,"body":{"kind":"plan","plan":{"version":1,"why":"One file, so one agent is enough.","parts":[]}}}

{"seq":6,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"agent","agent":{"id":"teo","name":"Tèo","role":"coder","model":"claude-sonnet-5-6","state":"working","part":"a","doing":"src/cart.js","waitsFor":[],"spend":{"input":900,"cached":0,"output":120,"usd":null},"skills":["Fix the cause"]}}}

{"seq":7,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"step","step":{"n":1,"tool":"edit","title":"src/cart.js","state":"ok","detail":null}}}

{"seq":8,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"run","run":{"id":"c1","command":"npm test","cwd":"D:/floors/j1-teo","state":"failed","code":1,"test":true}}}

{"seq":9,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"output","run":"c1","text":"1 test failed\n"}}

{"seq":10,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"files","version":2,"files":[{"path":"src/cart.js","mark":"changed","added":4,"removed":2}]}}

{"seq":11,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"ask","ask":{"id":"q1","command":"npm install left-pad","cwd":"D:/floors/j1-teo","why":"I need it to pad the numbers.","risk":"Installs software from the internet."}}}

{"seq":12,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"answered","ask":"q1","answer":"no"}}

{"seq":13,"at":1798390800000,"job":"j1","agent":"bom","body":{"kind":"review","review":{"part":"a","round":1,"passed":false,"notes":[{"path":"src/cart.js","line":14,"text":"Two coupons still give a negative total."}]}}}

{"seq":14,"at":1798390800000,"job":"j1","agent":null,"body":{"kind":"merge","merge":{"part":"a","state":"conflict","conflicts":[{"path":"src/format.js","agents":["teo","tun"]}]}}}

{"seq":15,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"note","note":{"id":"n1","note":{"agent":"teo","paper":"diff","version":2,"path":"src/cart.js","line":14,"quote":"  return total;","text":"Round here."},"reply":null}}}

{"seq":16,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"checkpoint","n":3,"title":"Before src/cart.js"}}

{"seq":17,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"shot","n":1,"title":"Cart","page":"dist","troubles":0}}

{"seq":17,"at":1798390800000,"job":"j1","agent":"teo","body":{"kind":"trouble","code":"offline","message":"The maker did not answer.","retryIn":6000}}

{"seq":18,"at":1798390800000,"job":"j1","agent":null,"body":{"kind":"summary","version":1,"text":"The total is right with two coupons. One test was added."}}
```
