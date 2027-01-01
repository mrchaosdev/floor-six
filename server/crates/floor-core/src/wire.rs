//! Every shape that goes over the wire. `docs/dev-api.md` explains them, `src/dev/wire.ts` is made from them:
//! `FLOOR_WRITE=1 cargo test -p floor-core wire` writes it, and without `FLOOR_WRITE` the test complains when it is behind.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

macro_rules! wire {
    ($($(#[$meta:meta])* $vis:vis $kind:ident $name:ident $body:tt)*) => {
        $(
            #[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
            #[serde(rename_all = "camelCase")]
            $(#[$meta])*
            $vis $kind $name $body
        )*

        /// The TypeScript half of this file.
        pub fn typescript() -> String {
            let config = ts_rs::Config::default();
            let mut out = String::from("// Made from server/crates/floor-core/src/wire.rs. Do not edit: run FLOOR_WRITE=1 cargo test -p floor-core wire\n");
            $(
                out.push_str("\nexport ");
                out.push_str(&<$name as TS>::decl(&config));
                out.push('\n');
            )*
            out
        }

        /// Whether `json` is a `name` and nothing else. The examples in `docs/dev-api.md` are checked with it.
        pub fn check(name: &str, json: &str) -> Result<(), String> {
            fn same<T: Serialize + for<'a> Deserialize<'a>>(json: &str) -> Result<(), String> {
                let given: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
                let read: T = serde_json::from_str(json).map_err(|e| e.to_string())?;
                let back = serde_json::to_value(read).map_err(|e| e.to_string())?;
                if back == given { Ok(()) } else { Err(format!("reads as {back}")) }
            }
            match name {
                $(stringify!($name) => same::<$name>(json),)*
                _ => Err(format!("there is no {name} in wire.rs")),
            }
        }

        /// Every shape by name.
        pub const NAMES: &[&str] = &[$(stringify!($name)),*];
    };
}

wire! {
    // ---- the server itself ----

    pub struct Health {
        pub version: String,
        pub os: String,
        /// Whether git is on this computer. Without it agents have no place to work.
        pub git: bool,
        /// Whether node is. The practice project runs its tests with it.
        pub node: bool,
        /// Whether agents can be locked into their own folder on this computer, and how.
        pub sandbox: Sandbox,
    }

    pub struct Sandbox {
        pub available: bool,
        /// What does it, or why it is missing.
        pub how: String,
        /// The system itself closes the network for commands that are not to have it.
        pub network: bool,
    }

    /// What the page of releases said. Nothing is installed.
    pub struct Update {
        /// The newest published version. Nothing when none is published.
        pub latest: Option<String>,
        /// Whether that is newer than this one.
        pub newer: bool,
        /// Where it can be had.
        pub page: String,
    }

    pub enum ErrorCode {
        BadRequest, NoToken, BadToken, ForeignHost, ForeignOrigin, NotFound,
        /// The path leads out of the project.
        Outside,
        NotText, TooLarge,
        /// The file is no longer the one you read.
        Changed,
        Exists, NoGit,
        /// Git said no. Its own words are in `detail`.
        GitRefused,
        /// Not in this state of the job.
        NotNow,
        BadKey, Offline, Budget, NotAllowed, Internal,
    }

    pub struct ApiError {
        pub code: ErrorCode,
        /// One sentence in English, for whoever reads the log. The page has its own words for every code.
        pub message: String,
        pub detail: Option<String>,
    }

    // ---- understanding code ----

    /// Whether a language server may run in this project, and which ones are on this computer.
    pub struct CodeHelp { pub on: bool, pub languages: Vec<CodeLanguage> }

    pub struct CodeLanguage {
        pub name: String,
        /// The ends of the names of its files, such as `ts`.
        pub files: Vec<String>,
        /// Nothing when there is none. `install` is the command that gets one.
        pub program: Option<String>,
        pub install: String,
    }

    pub struct PutCodeHelp { pub on: bool }

    pub enum CodeWish { Definition, Uses }

    /// `text` is the file as it is on the screen. Lines and columns begin with 1, and a column counts like a string of the page.
    pub struct AskCode { pub path: String, pub text: String, pub line: u32, pub column: u32, pub wish: CodeWish }

    pub struct CodePlaces {
        pub places: Vec<CodePlace>,
        /// How many more are not in the project, such as in the library of the language.
        pub outside: u32,
    }

    /// `text` is the line there.
    pub struct CodePlace { pub path: String, pub line: u32, pub column: u32, pub text: String }

    pub struct CheckCode { pub path: String, pub text: String }

    pub struct CodeProblems {
        /// It is still reading the project. Ask again later.
        pub ready: bool,
        pub problems: Vec<CodeProblem>,
    }

    pub struct CodeProblem { pub line: u32, pub column: u32, pub text: String, /** Otherwise a warning. */ pub error: bool }

    // ---- the project ----

    pub struct OpenProject { pub path: String }

    /// The folders in one folder of this computer.
    pub struct Folders {
        pub path: String,
        /// Nothing at the top of a drive.
        pub up: Option<String>,
        pub folders: Vec<Folder>,
        /// There are more than fit.
        pub more: bool,
        /// Where projects usually are, and the drives. Only when no path was asked for.
        pub places: Vec<Folder>,
    }

    pub struct Folder { pub name: String, pub path: String, pub git: bool }

    /// `into` is the folder in which the new one is made.
    pub struct CopyProject { pub address: String, pub into: String }

    /// Practice copies that nobody needs any more.
    pub struct OldCopies { pub count: u32 }

    pub struct Project {
        pub id: String,
        pub name: String,
        pub path: String,
        pub languages: Vec<String>,
        /// The command that runs its tests, when one was found.
        pub test: Option<String>,
        /// The file in which the project says how it wants to be worked on. The team reads it first.
        pub guide: Option<String>,
        /// Nothing when the folder has no git.
        pub git: Option<GitHead>,
        /// Whether the team may work here. For now only in practice copies.
        pub team: bool,
    }

    pub struct GitHead {
        /// Nothing when no branch is checked out.
        pub branch: Option<String>,
        /// Files with changes that are not committed.
        #[ts(type = "number")]
        pub dirty: u64,
    }

    pub enum EntryKind { File, Folder, Link }

    pub enum GitMark { Added, Changed, Deleted, Renamed, Untracked, Conflict }

    pub struct Entry {
        pub name: String,
        /// From the project folder, always with `/`.
        pub path: String,
        pub kind: EntryKind,
        #[ts(type = "number")]
        pub size: u64,
        /// For a folder: something in it has changed.
        pub git: Option<GitMark>,
    }

    /// A picture of the project.
    pub struct Picture {
        /// Such as `image/png`, by what is in the file.
        pub kind: String,
        /// In base64.
        pub data: String,
    }

    /// One folder. Folders inside it are asked for when they are opened.
    pub struct Tree {
        pub path: String,
        pub entries: Vec<Entry>,
        /// There was more than fits.
        pub cut: bool,
    }

    /// Paths for opening a file by name, best first.
    pub struct Found {
        pub paths: Vec<String>,
        /// Folders whose path fits. The top of the project is none of them.
        pub folders: Vec<String>,
        pub cut: bool,
    }

    pub enum FileState { Text, Binary, TooLarge }
    pub enum Eol { Lf, Crlf, Mixed }
    pub enum Encoding { Utf8, Utf8Bom, Utf16le, Utf16be }

    pub struct FileText {
        pub path: String,
        pub state: FileState,
        /// Only for text. Lines end in `\n` here, whatever the file does.
        pub text: Option<String>,
        /// Goes back with a save, so that a file changed by someone else is not overwritten.
        pub stamp: String,
        #[ts(type = "number")]
        pub size: u64,
        pub eol: Eol,
        pub encoding: Encoding,
    }

    pub struct SaveFile {
        pub path: String,
        pub text: String,
        /// The stamp of the version you read. Nothing makes a new file, and fails when there is one already.
        pub stamp: Option<String>,
    }

    pub struct Saved {
        pub path: String,
        pub stamp: String,
        #[ts(type = "number")]
        pub size: u64,
    }

    pub struct MakeEntry { pub path: String, pub kind: EntryKind }
    pub struct MoveEntry { pub from: String, pub to: String }
    pub struct TrashEntry { pub path: String }

    pub struct Hit {
        pub path: String,
        pub line: u32,
        /// Counted in UTF-16 units from 1, as the editor does.
        pub column: u32,
        pub length: u32,
        pub text: String,
    }

    pub struct Hits { pub hits: Vec<Hit>, pub files: u32, pub cut: bool }

    /// One line of a search that is still going on. The hits of one file are never in two of them.
    pub struct HitsPart {
        pub hits: Vec<Hit>,
        /// Nothing comes after this one.
        pub done: bool,
        /// There is more than was looked for. Only known at the end.
        pub cut: bool,
    }

    // ---- git, for the person at the keyboard ----

    pub struct GitFile {
        pub path: String,
        /// What it was called before.
        pub from: Option<String>,
        /// What will be in the next commit.
        pub staged: Option<GitMark>,
        /// What will not.
        pub unstaged: Option<GitMark>,
    }

    pub struct GitStatus {
        pub branch: Option<String>,
        pub branches: Vec<String>,
        pub ahead: u32,
        pub behind: u32,
        pub files: Vec<GitFile>,
    }

    pub struct GitPaths { pub paths: Vec<String> }
    pub struct GitCommit { pub message: String }
    /// What git writes on every commit. `everywhere`: for all projects on this computer, not only for this one.
    pub struct GitWho { pub name: String, pub email: String, pub everywhere: bool }
    pub struct GitSwitch { pub branch: String, pub create: bool }
    pub struct GitAskLog { pub path: Option<String>, pub limit: u32 }
    pub struct GitAskDiff { pub path: String, pub staged: bool }
    /// One piece of a change, exactly as `diff` gave it for the same `staged`. It goes to the other side: into the next commit, or out of it.
    pub struct GitPart { pub path: String, pub staged: bool, pub hunk: Hunk }

    pub struct Commit {
        pub id: String,
        pub subject: String,
        pub author: String,
        /// Milliseconds since 1970, as everywhere here.
        #[ts(type = "number")]
        pub at: u64,
    }

    pub struct GitLog { pub commits: Vec<Commit>, pub cut: bool }

    // ---- changes ----

    pub enum LineKind { Same, Add, Del }

    pub struct DiffLine {
        pub kind: LineKind,
        pub text: String,
        pub old: Option<u32>,
        pub new: Option<u32>,
    }

    pub struct Hunk {
        pub old_start: u32,
        pub old_lines: u32,
        pub new_start: u32,
        pub new_lines: u32,
        pub lines: Vec<DiffLine>,
    }

    pub struct FileDiff {
        pub path: String,
        pub from: Option<String>,
        pub mark: GitMark,
        pub binary: bool,
        pub added: u32,
        pub removed: u32,
        pub hunks: Vec<Hunk>,
    }

    pub struct Diff { pub files: Vec<FileDiff> }

    // ---- terminals ----

    pub struct OpenTerminal {
        pub project: String,
        /// Nothing takes the usual one of this computer.
        pub shell: Option<String>,
        pub cols: u16,
        pub rows: u16,
    }

    pub struct Terminal { pub id: String, pub project: String, pub shell: String }

    /// What the page sends over the socket, as text.
    #[serde(tag = "kind", rename_all_fields = "camelCase")]
    pub enum TerminalIn {
        Input { text: String },
        Resize { cols: u16, rows: u16 },
    }

    /// What the page gets as text. What the shell prints comes as binary, untouched.
    #[serde(tag = "kind", rename_all_fields = "camelCase")]
    pub enum TerminalOut { Exit { code: Option<i32> } }

    // ---- jobs ----

    /// How much an agent does without asking.
    pub enum Trust {
        /// Every command and every change.
        AskAll,
        /// Only what is not on the safe list.
        AskSome,
        /// Whatever stays inside its own folder. Pushing and deleting outside it are never allowed.
        InFolder,
    }

    pub struct NewJob {
        pub project: String,
        pub text: String,
        /// In dollars. Nothing means no limit was set.
        pub budget: Option<f64>,
        pub trust: Trust,
        /// Files the person pointed at, and folders, which end in `/`.
        pub files: Vec<String>,
    }

    pub enum JobState { Planning, Approval, Working, Paused, Merging, Ready, Accepted, Stopped, Failed }

    pub struct Spend {
        #[ts(type = "number")]
        pub input: u64,
        #[ts(type = "number")]
        pub cached: u64,
        #[ts(type = "number")]
        pub output: u64,
        /// In dollars. Nothing when the price of a model is not known.
        pub usd: Option<f64>,
    }

    pub struct Job {
        pub id: String,
        pub project: String,
        pub text: String,
        pub state: JobState,
        pub trust: Trust,
        pub budget: Option<f64>,
        pub spend: Spend,
        #[ts(type = "number")]
        pub created: u64,
    }

    pub struct PlanPart {
        pub id: String,
        pub title: String,
        pub brief: String,
        pub agent: String,
        /// The files it will probably touch.
        pub files: Vec<String>,
        /// The parts that must be finished first.
        pub after: Vec<String>,
        /// How anyone can tell that it is done.
        pub done: String,
        /// In dollars.
        pub estimate: Option<f64>,
    }

    pub struct Plan {
        pub version: u32,
        /// Why it was split this way, or why it was not.
        pub why: String,
        pub parts: Vec<PlanPart>,
    }

    /// Starts the work. The plan may have been changed; `plan.version` must be the one that was shown.
    pub struct Approve { pub plan: Plan }

    pub enum Role { Lead, Scout, Coder, Checker }
    pub enum AgentState { Waiting, Thinking, Working, Asking, Paused, Done, Stopped, Failed }

    pub struct Agent {
        pub id: String,
        pub name: String,
        pub role: Role,
        pub model: String,
        pub state: AgentState,
        pub part: Option<String>,
        /// A few words, such as the file it is in.
        pub doing: String,
        /// The agents it waits for.
        pub waits_for: Vec<String>,
        pub spend: Spend,
        /// The names of the skills it works with in this job.
        #[serde(default)]
        pub skills: Vec<String>,
    }

    // ---- the team ----

    /// One of the team, as the person set it up. `lead` is `hai` and `checker` is `bom`; everybody else is a `coder`.
    pub struct Mate {
        pub id: String,
        pub name: String,
        pub role: Role,
        pub model: String,
        /// The ids of its skills.
        pub skills: Vec<String>,
    }

    /// `own` was written here. `home` comes from the folder of the person and is only read.
    pub enum SkillFrom { Own, Home }

    pub struct Skill {
        pub id: String,
        pub name: String,
        /// When it helps, in a sentence. No model reads this.
        pub about: String,
        /// What goes behind the usual words of whoever carries it.
        pub text: String,
        pub from: SkillFrom,
    }

    pub struct Crew {
        pub mates: Vec<Mate>,
        pub skills: Vec<Skill>,
        /// The ones that can be chosen: those of every maker that is connected, or of Claude when nobody is.
        pub models: Vec<Model>,
    }

    pub struct Model {
        pub name: String,
        /// `claude`, `own` for the address of the person, or `fake` for a script.
        pub maker: String,
        /// Nothing when nobody knows it. Then it cannot be used together with a limit.
        pub price: Option<Price>,
    }
    /// Dollars for a million tokens. `cached` is for what the maker still had in its memory.
    pub struct Price { pub input: f64, pub output: f64, pub cached: f64 }

    /// Everything at once. Skills that are not `own` are left as they are.
    pub struct PutCrew { pub mates: Vec<Mate>, pub skills: Vec<Skill> }

    pub enum ControlAction { Pause, Resume, Stop }
    /// For one agent, or for the whole team when no agent is named.
    pub struct Control { pub action: ControlAction, pub agent: Option<String> }

    pub enum Paper { Plan, Steps, Diff, Tests, Picture, Summary }

    pub struct NewNote {
        /// Who wrote what the note is about.
        pub agent: String,
        pub paper: Paper,
        /// The version of the paper you were looking at.
        pub version: u32,
        pub path: Option<String>,
        /// In the new file.
        pub line: Option<u32>,
        /// What that line said, so the note can move along with it.
        pub quote: Option<String>,
        pub text: String,
    }
    pub struct NewNotes { pub notes: Vec<NewNote> }

    pub struct NoteReply {
        pub changed: bool,
        pub text: String,
        /// The version of the paper that answers the note.
        pub version: u32,
    }

    pub struct Note {
        pub id: String,
        pub note: NewNote,
        pub reply: Option<NoteReply>,
    }

    pub enum AskAnswer { Once, Job, No }
    pub struct AnswerAsk { pub answer: AskAnswer }

    pub struct Ask {
        pub id: String,
        /// Whole, never shortened.
        pub command: String,
        /// The folder it would run in.
        pub cwd: String,
        /// In the words of the agent. Not to be trusted.
        pub why: String,
        /// In the words of the policy: what made it ask.
        pub risk: String,
    }

    pub struct Accept {
        /// Nothing takes them all.
        pub files: Option<Vec<String>>,
    }

    pub enum StepState { Running, Ok, Failed }
    pub struct Step {
        pub n: u32,
        /// `read`, `search`, `edit`, `run`, `look` at a page, `outside` for a tool of the person, or `say` for a thought worth showing.
        pub tool: String,
        pub title: String,
        pub state: StepState,
        pub detail: Option<String>,
    }

    pub enum RunState { Running, Passed, Failed, Stopped }
    pub struct Run {
        pub id: String,
        pub command: String,
        pub cwd: String,
        pub state: RunState,
        pub code: Option<i32>,
        /// It is the test command of the project.
        pub test: bool,
    }

    pub struct ChangedFile { pub path: String, pub mark: GitMark, pub added: u32, pub removed: u32 }

    pub struct ReviewNote { pub path: Option<String>, pub line: Option<u32>, pub text: String }

    pub struct Review {
        pub part: String,
        /// The first check is round 1.
        pub round: u32,
        pub passed: bool,
        pub notes: Vec<ReviewNote>,
    }

    pub struct Conflict { pub path: String, pub agents: Vec<String> }

    pub enum MergeState { Running, Clean, Conflict }
    pub struct Merge { pub part: String, pub state: MergeState, pub conflicts: Vec<Conflict> }

    // ---- makers ----

    /// `memory` is gone when the server ends. `safe` is the place of the system for passwords.
    pub enum KeyPlace { None, Memory, Safe }
    pub struct Makers {
        /// What the system calls its place for passwords. Nothing where we cannot use one.
        pub safe: Option<String>,
        /// A script plays the maker, and no key is taken.
        pub script: bool,
        pub claude: KeyPlace,
        pub own: Option<Own>,
    }
    /// An address that speaks the Chat Completions of OpenAI, and which models of it are used.
    pub struct Own {
        pub address: String,
        /// Not when its key was only in the memory of a server that ended.
        pub ready: bool,
        pub key: KeyPlace,
        pub models: Vec<OwnModel>,
    }
    pub struct OwnModel { pub name: String, pub price: Option<Price> }

    pub struct PutKey { pub key: String, pub keep: bool }
    /// Without a `key` the one from before stays, but only for the same address. An empty one means that none is needed.
    pub struct PutOwn { pub address: String, pub key: Option<String>, pub keep: bool, pub models: Vec<OwnModel> }
    /// Asks an address which models it has.
    pub struct LookOwn { pub address: String, pub key: Option<String> }
    /// Asks a model one short question.
    pub struct TryModel { pub model: String }
    /// Without `tools` it only talks, and an agent needs hands.
    pub struct Tried { pub tools: bool, pub spend: Spend }

    // ---- a few lines at once ----

    /// The person chose lines of an open file and says what should change in them. `text` is the whole file as it is on the page,
    /// with `\n` at the ends, and `from` and `to` are lines of it, counted from 1.
    pub struct ChangeLines { pub path: String, pub text: String, pub from: u32, pub to: u32, pub wish: String }
    /// The lines for the place of the chosen ones, empty to take them out. Without a `text` the model did not do it and `said` why.
    pub struct ChangedLines { pub text: Option<String>, pub said: String, pub model: String, pub spend: Spend }

    // ---- money ----

    /// In dollars, for all jobs of the last 24 hours together. Nothing takes the limit away.
    pub struct PutLimit { pub usd: Option<f64> }
    pub struct DayLimit {
        pub usd: Option<f64>,
        /// What those 24 hours have cost.
        pub spend: Spend,
    }

    // ---- how the team works ----

    /// How many work at the same time, between 1 and 6: agents in one job, and jobs.
    pub struct Pace { pub agents: u32, pub jobs: u32 }

    /// What a person decided for one project. Every rule is the beginning of a command.
    pub struct ProjectRules {
        /// Instead of the command that was found.
        pub test: Option<String>,
        /// The command that was found for the tests.
        pub found: Option<String>,
        /// Runs without asking.
        pub run: Vec<String>,
        /// Always asks first.
        pub ask: Vec<String>,
        pub never: Vec<String>,
        /// Files with keys that agents may read as they are.
        pub show: Vec<String>,
    }

    pub struct PutRules {
        pub test: Option<String>,
        pub run: Vec<String>,
        pub ask: Vec<String>,
        pub never: Vec<String>,
        pub show: Vec<String>,
    }

    /// A program of the person that agents may use, over the Model Context Protocol.
    pub struct OutsideTool {
        pub name: String,
        /// The one line that starts it.
        pub command: String,
        /// Names of variables of this computer that it gets, such as `GITHUB_TOKEN`. What is in them is never written down.
        pub hands: Vec<String>,
        pub on: bool,
    }
    pub struct OutsideTools { pub tools: Vec<OutsideTool> }
    /// What such a program can do, in its own words. Not to be trusted.
    pub struct OutsideSkill { pub name: String, pub about: String }
    pub struct OutsideSkills { pub skills: Vec<OutsideSkill> }

    /// Where 3AM keeps its own things on this computer.
    pub struct Home { pub path: String }

    // ---- events ----

    /// Everything that happens comes as one of these, in order.
    pub struct Event {
        /// Goes up by one each time.
        #[ts(type = "number")]
        pub seq: u64,
        #[ts(type = "number")]
        pub at: u64,
        pub job: Option<String>,
        pub agent: Option<String>,
        pub body: EventBody,
    }

    #[serde(tag = "kind", rename_all_fields = "camelCase")]
    pub enum EventBody {
        /// Always first on a connection. Another `run` than before: the server was restarted, forget everything and start at 0.
        Hello { run: String, #[ts(type = "number")] latest: u64 },
        /// What you asked for is no longer kept. Forget everything: what follows starts at `oldest`.
        Gap { #[ts(type = "number")] oldest: u64 },
        Project { project: Project },
        /// Files changed on disk, by anyone. `all` stands for more than are worth naming.
        Disk { project: String, paths: Vec<String>, all: bool },
        TerminalClosed { id: String },
        Job { job: Job },
        Plan { plan: Plan },
        Agent { agent: Agent },
        Step { step: Step },
        Run { run: Run },
        Output { run: String, text: String },
        Files { version: u32, files: Vec<ChangedFile> },
        Ask { ask: Ask },
        Answered { ask: String, answer: AskAnswer },
        Review { review: Review },
        Merge { merge: Merge },
        Note { note: Note },
        Checkpoint { n: u32, title: String },
        /// An agent looked at a page it made. `title` is the one of the page, `troubles` is how much went wrong in it.
        Shot { n: u32, title: String, page: String, troubles: u32 },
        /// Something went wrong. With `retry_in` it is tried again after that many milliseconds.
        Trouble { code: ErrorCode, message: String, #[ts(type = "number | null")] retry_in: Option<u64> },
        Summary { version: u32, text: String },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf};

    fn repo(path: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .join(path)
    }

    #[test]
    fn wire_ts_is_up_to_date() {
        let file = repo("src/dev/wire.ts");
        let made = typescript();
        if std::env::var_os("FLOOR_WRITE").is_some() {
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(&file, &made).unwrap();
        }
        let there = fs::read_to_string(&file)
            .unwrap_or_default()
            .replace("\r\n", "\n");
        assert!(
            there == made,
            "src/dev/wire.ts is behind wire.rs: run FLOOR_WRITE=1 cargo test -p floor-core wire"
        );
    }

    #[test]
    fn wire_examples_in_the_docs_are_real() {
        let doc = fs::read_to_string(repo("docs/dev-api.md"))
            .unwrap()
            .replace("\r\n", "\n");
        let mut seen = 0;
        for block in doc.split("```json ").skip(1) {
            let (name, rest) = block.split_once('\n').unwrap();
            let json = rest.split("\n```").next().unwrap();
            for one in json.split("\n\n") {
                if let Err(why) = check(name.trim(), one) {
                    panic!("the {name} example is wrong: {why}\n{one}");
                }
                seen += 1;
            }
        }
        assert!(seen > 40, "only {seen} examples were found");
    }
}
