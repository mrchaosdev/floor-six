// Made from server/crates/floor-core/src/wire.rs. Do not edit: run FLOOR_WRITE=1 cargo test -p floor-core wire

export type Health = { version: string, os: string, 
/**
 * Whether git is on this computer. Without it agents have no place to work.
 */
git: boolean, 
/**
 * Whether node is. The practice project runs its tests with it.
 */
node: boolean, 
/**
 * Whether agents can be locked into their own folder on this computer, and how.
 */
sandbox: Sandbox, };

export type Sandbox = { available: boolean, 
/**
 * What does it, or why it is missing.
 */
how: string, 
/**
 * The system itself closes the network for commands that are not to have it.
 */
network: boolean, };

export type Update = { 
/**
 * The newest published version. Nothing when none is published.
 */
latest: string | null, 
/**
 * Whether that is newer than this one.
 */
newer: boolean, 
/**
 * Where it can be had.
 */
page: string, };

export type ErrorCode = "badRequest" | "noToken" | "badToken" | "foreignHost" | "foreignOrigin" | "notFound" | "outside" | "notText" | "tooLarge" | "changed" | "exists" | "noGit" | "gitRefused" | "notNow" | "badKey" | "offline" | "budget" | "notAllowed" | "internal";

export type ApiError = { code: ErrorCode, 
/**
 * One sentence in English, for whoever reads the log. The page has its own words for every code.
 */
message: string, detail: string | null, };

export type CodeHelp = { on: boolean, languages: Array<CodeLanguage>, };

export type CodeLanguage = { name: string, 
/**
 * The ends of the names of its files, such as `ts`.
 */
files: Array<string>, 
/**
 * Nothing when there is none. `install` is the command that gets one.
 */
program: string | null, install: string, };

export type PutCodeHelp = { on: boolean, };

export type CodeWish = "definition" | "uses";

export type AskCode = { path: string, text: string, line: number, column: number, wish: CodeWish, };

export type CodePlaces = { places: Array<CodePlace>, 
/**
 * How many more are not in the project, such as in the library of the language.
 */
outside: number, };

export type CodePlace = { path: string, line: number, column: number, text: string, };

export type CheckCode = { path: string, text: string, };

export type CodeProblems = { 
/**
 * It is still reading the project. Ask again later.
 */
ready: boolean, problems: Array<CodeProblem>, };

export type CodeProblem = { line: number, column: number, text: string, 
/**
 * Otherwise a warning. 
 */
error: boolean, };

export type OpenProject = { path: string, };

export type Folders = { path: string, 
/**
 * Nothing at the top of a drive.
 */
up: string | null, folders: Array<Folder>, 
/**
 * There are more than fit.
 */
more: boolean, 
/**
 * Where projects usually are, and the drives. Only when no path was asked for.
 */
places: Array<Folder>, };

export type Folder = { name: string, path: string, git: boolean, };

export type CopyProject = { address: string, into: string, };

export type OldCopies = { count: number, };

export type Project = { id: string, name: string, path: string, languages: Array<string>, 
/**
 * The command that runs its tests, when one was found.
 */
test: string | null, 
/**
 * The file in which the project says how it wants to be worked on. The team reads it first.
 */
guide: string | null, 
/**
 * Nothing when the folder has no git.
 */
git: GitHead | null, 
/**
 * Whether the team may work here. For now only in practice copies.
 */
team: boolean, };

export type GitHead = { 
/**
 * Nothing when no branch is checked out.
 */
branch: string | null, 
/**
 * Files with changes that are not committed.
 */
dirty: number, };

export type EntryKind = "file" | "folder" | "link";

export type GitMark = "added" | "changed" | "deleted" | "renamed" | "untracked" | "conflict";

export type Entry = { name: string, 
/**
 * From the project folder, always with `/`.
 */
path: string, kind: EntryKind, size: number, 
/**
 * For a folder: something in it has changed.
 */
git: GitMark | null, };

export type Picture = { 
/**
 * Such as `image/png`, by what is in the file.
 */
kind: string, 
/**
 * In base64.
 */
data: string, };

export type Tree = { path: string, entries: Array<Entry>, 
/**
 * There was more than fits.
 */
cut: boolean, };

export type Found = { paths: Array<string>, 
/**
 * Folders whose path fits. The top of the project is none of them.
 */
folders: Array<string>, cut: boolean, };

export type FileState = "text" | "binary" | "tooLarge";

export type Eol = "lf" | "crlf" | "mixed";

export type Encoding = "utf8" | "utf8Bom" | "utf16le" | "utf16be";

export type FileText = { path: string, state: FileState, 
/**
 * Only for text. Lines end in `\n` here, whatever the file does.
 */
text: string | null, 
/**
 * Goes back with a save, so that a file changed by someone else is not overwritten.
 */
stamp: string, size: number, eol: Eol, encoding: Encoding, };

export type SaveFile = { path: string, text: string, 
/**
 * The stamp of the version you read. Nothing makes a new file, and fails when there is one already.
 */
stamp: string | null, };

export type Saved = { path: string, stamp: string, size: number, };

export type MakeEntry = { path: string, kind: EntryKind, };

export type MoveEntry = { from: string, to: string, };

export type TrashEntry = { path: string, };

export type Hit = { path: string, line: number, 
/**
 * Counted in UTF-16 units from 1, as the editor does.
 */
column: number, length: number, text: string, };

export type Hits = { hits: Array<Hit>, files: number, cut: boolean, };

export type HitsPart = { hits: Array<Hit>, 
/**
 * Nothing comes after this one.
 */
done: boolean, 
/**
 * There is more than was looked for. Only known at the end.
 */
cut: boolean, };

export type GitFile = { path: string, 
/**
 * What it was called before.
 */
from: string | null, 
/**
 * What will be in the next commit.
 */
staged: GitMark | null, 
/**
 * What will not.
 */
unstaged: GitMark | null, };

export type GitStatus = { branch: string | null, branches: Array<string>, ahead: number, behind: number, files: Array<GitFile>, };

export type GitPaths = { paths: Array<string>, };

export type GitCommit = { message: string, };

export type GitWho = { name: string, email: string, everywhere: boolean, };

export type GitSwitch = { branch: string, create: boolean, };

export type GitAskLog = { path: string | null, limit: number, };

export type GitAskDiff = { path: string, staged: boolean, };

export type GitPart = { path: string, staged: boolean, hunk: Hunk, };

export type Commit = { id: string, subject: string, author: string, 
/**
 * Milliseconds since 1970, as everywhere here.
 */
at: number, };

export type GitLog = { commits: Array<Commit>, cut: boolean, };

export type LineKind = "same" | "add" | "del";

export type DiffLine = { kind: LineKind, text: string, old: number | null, new: number | null, };

export type Hunk = { oldStart: number, oldLines: number, newStart: number, newLines: number, lines: Array<DiffLine>, };

export type FileDiff = { path: string, from: string | null, mark: GitMark, binary: boolean, added: number, removed: number, hunks: Array<Hunk>, };

export type Diff = { files: Array<FileDiff>, };

export type OpenTerminal = { project: string, 
/**
 * Nothing takes the usual one of this computer.
 */
shell: string | null, cols: number, rows: number, };

export type Terminal = { id: string, project: string, shell: string, };

export type TerminalIn = { "kind": "input", text: string, } | { "kind": "resize", cols: number, rows: number, };

export type TerminalOut = { "kind": "exit", code: number | null, };

export type Trust = "askAll" | "askSome" | "inFolder";

export type NewJob = { project: string, text: string, 
/**
 * In dollars. Nothing means no limit was set.
 */
budget: number | null, trust: Trust, 
/**
 * Files the person pointed at, and folders, which end in `/`.
 */
files: Array<string>, };

export type JobState = "planning" | "approval" | "working" | "paused" | "merging" | "ready" | "accepted" | "stopped" | "failed";

export type Spend = { input: number, cached: number, output: number, 
/**
 * In dollars. Nothing when the price of a model is not known.
 */
usd: number | null, };

export type Job = { id: string, project: string, text: string, state: JobState, trust: Trust, budget: number | null, spend: Spend, created: number, };

export type PlanPart = { id: string, title: string, brief: string, agent: string, 
/**
 * The files it will probably touch.
 */
files: Array<string>, 
/**
 * The parts that must be finished first.
 */
after: Array<string>, 
/**
 * How anyone can tell that it is done.
 */
done: string, 
/**
 * In dollars.
 */
estimate: number | null, };

export type Plan = { version: number, 
/**
 * Why it was split this way, or why it was not.
 */
why: string, parts: Array<PlanPart>, };

export type Approve = { plan: Plan, };

export type Role = "lead" | "scout" | "coder" | "checker";

export type AgentState = "waiting" | "thinking" | "working" | "asking" | "paused" | "done" | "stopped" | "failed";

export type Agent = { id: string, name: string, role: Role, model: string, state: AgentState, part: string | null, 
/**
 * A few words, such as the file it is in.
 */
doing: string, 
/**
 * The agents it waits for.
 */
waitsFor: Array<string>, spend: Spend, 
/**
 * The names of the skills it works with in this job.
 */
skills: Array<string>, };

export type Mate = { id: string, name: string, role: Role, model: string, 
/**
 * The ids of its skills.
 */
skills: Array<string>, };

export type SkillFrom = "own" | "home";

export type Skill = { id: string, name: string, 
/**
 * When it helps, in a sentence. No model reads this.
 */
about: string, 
/**
 * What goes behind the usual words of whoever carries it.
 */
text: string, from: SkillFrom, };

export type Crew = { mates: Array<Mate>, skills: Array<Skill>, 
/**
 * The ones that can be chosen: those of every maker that is connected, or of Claude when nobody is.
 */
models: Array<Model>, };

export type Model = { name: string, 
/**
 * `claude`, `own` for the address of the person, or `fake` for a script.
 */
maker: string, 
/**
 * Nothing when nobody knows it. Then it cannot be used together with a limit.
 */
price: Price | null, };

export type Price = { input: number, output: number, cached: number, };

export type PutCrew = { mates: Array<Mate>, skills: Array<Skill>, };

export type ControlAction = "pause" | "resume" | "stop";

export type Control = { action: ControlAction, agent: string | null, };

export type Paper = "plan" | "steps" | "diff" | "tests" | "picture" | "summary";

export type NewNote = { 
/**
 * Who wrote what the note is about.
 */
agent: string, paper: Paper, 
/**
 * The version of the paper you were looking at.
 */
version: number, path: string | null, 
/**
 * In the new file.
 */
line: number | null, 
/**
 * What that line said, so the note can move along with it.
 */
quote: string | null, text: string, };

export type NewNotes = { notes: Array<NewNote>, };

export type NoteReply = { changed: boolean, text: string, 
/**
 * The version of the paper that answers the note.
 */
version: number, };

export type Note = { id: string, note: NewNote, reply: NoteReply | null, };

export type AskAnswer = "once" | "job" | "no";

export type AnswerAsk = { answer: AskAnswer, };

export type Ask = { id: string, 
/**
 * Whole, never shortened.
 */
command: string, 
/**
 * The folder it would run in.
 */
cwd: string, 
/**
 * In the words of the agent. Not to be trusted.
 */
why: string, 
/**
 * In the words of the policy: what made it ask.
 */
risk: string, };

export type Accept = { 
/**
 * Nothing takes them all.
 */
files: Array<string> | null, };

export type StepState = "running" | "ok" | "failed";

export type Step = { n: number, 
/**
 * `read`, `search`, `edit`, `run`, `look` at a page, `outside` for a tool of the person, or `say` for a thought worth showing.
 */
tool: string, title: string, state: StepState, detail: string | null, };

export type RunState = "running" | "passed" | "failed" | "stopped";

export type Run = { id: string, command: string, cwd: string, state: RunState, code: number | null, 
/**
 * It is the test command of the project.
 */
test: boolean, };

export type ChangedFile = { path: string, mark: GitMark, added: number, removed: number, };

export type ReviewNote = { path: string | null, line: number | null, text: string, };

export type Review = { part: string, 
/**
 * The first check is round 1.
 */
round: number, passed: boolean, notes: Array<ReviewNote>, };

export type Conflict = { path: string, agents: Array<string>, };

export type MergeState = "running" | "clean" | "conflict";

export type Merge = { part: string, state: MergeState, conflicts: Array<Conflict>, };

export type KeyPlace = "none" | "memory" | "safe";

export type Makers = { 
/**
 * What the system calls its place for passwords. Nothing where we cannot use one.
 */
safe: string | null, 
/**
 * A script plays the maker, and no key is taken.
 */
script: boolean, claude: KeyPlace, own: Own | null, };

export type Own = { address: string, 
/**
 * Not when its key was only in the memory of a server that ended.
 */
ready: boolean, key: KeyPlace, models: Array<OwnModel>, };

export type OwnModel = { name: string, price: Price | null, };

export type PutKey = { key: string, keep: boolean, };

export type PutOwn = { address: string, key: string | null, keep: boolean, models: Array<OwnModel>, };

export type LookOwn = { address: string, key: string | null, };

export type TryModel = { model: string, };

export type Tried = { tools: boolean, spend: Spend, };

export type ChangeLines = { path: string, text: string, from: number, to: number, wish: string, };

export type ChangedLines = { text: string | null, said: string, model: string, spend: Spend, };

export type PutLimit = { usd: number | null, };

export type DayLimit = { usd: number | null, 
/**
 * What those 24 hours have cost.
 */
spend: Spend, };

export type Pace = { agents: number, jobs: number, };

export type ProjectRules = { 
/**
 * Instead of the command that was found.
 */
test: string | null, 
/**
 * The command that was found for the tests.
 */
found: string | null, 
/**
 * Runs without asking.
 */
run: Array<string>, 
/**
 * Always asks first.
 */
ask: Array<string>, never: Array<string>, 
/**
 * Files with keys that agents may read as they are.
 */
show: Array<string>, };

export type PutRules = { test: string | null, run: Array<string>, ask: Array<string>, never: Array<string>, show: Array<string>, };

export type OutsideTool = { name: string, 
/**
 * The one line that starts it.
 */
command: string, 
/**
 * Names of variables of this computer that it gets, such as `GITHUB_TOKEN`. What is in them is never written down.
 */
hands: Array<string>, on: boolean, };

export type OutsideTools = { tools: Array<OutsideTool>, };

export type OutsideSkill = { name: string, about: string, };

export type OutsideSkills = { skills: Array<OutsideSkill>, };

export type Home = { path: string, };

export type Event = { 
/**
 * Goes up by one each time.
 */
seq: number, at: number, job: string | null, agent: string | null, body: EventBody, };

export type EventBody = { "kind": "hello", run: string, latest: number, } | { "kind": "gap", oldest: number, } | { "kind": "project", project: Project, } | { "kind": "disk", project: string, paths: Array<string>, all: boolean, } | { "kind": "terminalClosed", id: string, } | { "kind": "job", job: Job, } | { "kind": "plan", plan: Plan, } | { "kind": "agent", agent: Agent, } | { "kind": "step", step: Step, } | { "kind": "run", run: Run, } | { "kind": "output", run: string, text: string, } | { "kind": "files", version: number, files: Array<ChangedFile>, } | { "kind": "ask", ask: Ask, } | { "kind": "answered", ask: string, answer: AskAnswer, } | { "kind": "review", review: Review, } | { "kind": "merge", merge: Merge, } | { "kind": "note", note: Note, } | { "kind": "checkpoint", n: number, title: string, } | { "kind": "shot", n: number, title: string, page: string, troubles: number, } | { "kind": "trouble", code: ErrorCode, message: string, retryIn: number | null, } | { "kind": "summary", version: number, text: string, };
