//! What an agent may run: at once, only after the person said yes, or never.
//!
//! This reads the letters of a command. It does not lock anybody in: a program that is allowed to run, such as the tests
//! of the project, does whatever is written in it. Where it may write is up to [`crate::sandbox`].

mod words;

pub use words::Shell;

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Trust},
};
use floor_repo::root::{Root, clean};
use serde::{Deserialize, Serialize};
use std::{
    cell::OnceCell,
    collections::{HashMap, HashSet},
    fs, io,
    path::{Path, PathBuf},
};
use words::{Simple, Word, cut};

#[derive(Debug, Clone, PartialEq)]
pub enum Verdict {
    Run,
    Ask {
        /// For the person: what made it ask.
        risk: String,
        /// Understood completely, and it only touches the folder of the agent.
        inside: bool,
    },
    Never {
        why: String,
    },
}

impl Verdict {
    fn rank(&self) -> u8 {
        match self {
            Self::Run => 0,
            Self::Ask { inside: true, .. } => 1,
            Self::Ask { .. } => 2,
            Self::Never { .. } => 3,
        }
    }

    /// How much the person lets agents do in this job changes what is asked, and never what is forbidden.
    pub fn under(self, trust: &Trust) -> Self {
        match (self, trust) {
            (Self::Run, Trust::AskAll) => Self::Ask {
                risk: "You asked to see every command.".into(),
                inside: true,
            },
            (Self::Ask { inside: true, .. }, Trust::InFolder) => Self::Run,
            (other, _) => other,
        }
    }
}

/// Beginnings of commands, word by word: `npm run lint` also stands for `npm run lint -- --fix`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Rules {
    pub run: Vec<String>,
    pub ask: Vec<String>,
    pub never: Vec<String>,
    /// Files with keys that the maker of the model may see, by their paths. Only the person can say so.
    pub show: Vec<String>,
}

/// More than anybody writes by hand.
const MOST_RULES: usize = 100;
const LONGEST_RULE: usize = 200;

/// Where the rules of the person for a project are, in our own folder.
pub fn rules_file(data: &Path, project: &str) -> PathBuf {
    data.join("rules").join(format!("{project}.json"))
}

impl Rules {
    /// Puts in order what a person typed, and refuses what would never fit anything.
    pub fn tidy(mut self) -> Result<Self> {
        for all in [
            &mut self.run,
            &mut self.ask,
            &mut self.never,
            &mut self.show,
        ] {
            for one in all.iter_mut() {
                *one = one.trim().to_owned();
            }
            all.retain(|one| !one.is_empty());
            let mut seen = HashSet::new();
            all.retain(|one| seen.insert(one.clone()));
            let odd = |one: &String| one.len() > LONGEST_RULE || one.chars().any(char::is_control);
            if all.len() > MOST_RULES || all.iter().any(odd) {
                return Err(ApiError::new(
                    ErrorCode::BadRequest,
                    "A rule is one short line, and there are at most 100 of a kind.",
                ));
            }
        }
        for one in &mut self.show {
            *one = clean(one)?;
        }
        Ok(self)
    }

    pub fn write(&self, file: &Path) -> Result<()> {
        if let Some(folder) = file.parent() {
            fs::create_dir_all(folder)?;
        }
        let new = file.with_extension("new");
        fs::write(
            &new,
            serde_json::to_vec_pretty(self).map_err(io::Error::other)?,
        )?;
        floor_repo::write::rename(&new, file)?;
        Ok(())
    }

    /// Nothing there is fine. Something that cannot be read is an error, because it may have been meant to forbid.
    pub fn read(file: &Path) -> Result<Self> {
        match fs::read_to_string(file) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            text => serde_json::from_str(&text?).map_err(|error| {
                ApiError::new(
                    ErrorCode::BadRequest,
                    "The rules of this project cannot be read.",
                )
                .with(error)
            }),
        }
    }
}

/// The rules of the person come from our data folder. The ones in the project may have been written by a stranger, so
/// they can only make it stricter.
#[derive(Debug, Clone, Default)]
pub struct Policy {
    run: Vec<Vec<String>>,
    ask: Vec<Vec<String>>,
    never: Vec<Vec<String>>,
    show: Vec<String>,
}

impl Policy {
    pub fn new(person: Rules, project: Rules) -> Self {
        let cut = |all: Vec<String>| -> Vec<Vec<String>> {
            all.iter()
                .map(|one| one.split_whitespace().map(str::to_lowercase).collect())
                .filter(|words: &Vec<_>| !words.is_empty())
                .collect()
        };
        Self {
            run: cut(person.run),
            ask: cut([person.ask, project.ask].concat()),
            never: cut([person.never, project.never].concat()),
            show: person
                .show
                .iter()
                .filter_map(|one| clean(one).ok())
                .collect(),
        }
    }

    /// Files that agents may read although they may hold keys.
    pub fn shown(&self) -> &[String] {
        &self.show
    }

    pub fn judge(&self, line: &str, shell: Shell, here: &Here) -> Verdict {
        self.judge_with_network(line, shell, here).0
    }

    /// Also whether the line needs the network. That is kept apart from the verdict: a rule of the person may let the
    /// line run without asking, and it still needs what it needs.
    pub fn judge_with_network(&self, line: &str, shell: Shell, here: &Here) -> (Verdict, bool) {
        let mut judge = Judge {
            policy: self,
            here,
            wheres: vec![Where::In(Vec::new())],
            verdict: Verdict::Run,
            depth: 0,
            network: false,
        };
        judge.line(line, shell);
        (judge.verdict, judge.network)
    }
}

/// The folder in which a command would run.
pub struct Here<'a> {
    root: &'a Root,
    scripts: OnceCell<Option<HashMap<String, String>>>,
    secrets: OnceCell<Vec<String>>,
    /// The short names for git of this computer.
    aliases: HashMap<String, String>,
}

/// Files that hold keys. By their names only: looking inside would be too late.
pub fn is_secret(path: &str) -> bool {
    let path = path.replace('\\', "/").to_lowercase();
    let parts: Vec<&str> = path
        .split('/')
        .map(|part| part.trim_end_matches(['.', ' ']))
        .filter(|part| !part.is_empty())
        .collect();
    let Some(name) = parts.last() else {
        return false;
    };
    // A second name for the same content, as Windows has them.
    let name = name.split(':').next().unwrap_or(name);
    let sample = [".example", ".sample", ".template", ".dist"];
    if (name.starts_with(".env") || name.ends_with(".env"))
        && !sample.iter().any(|end| name.ends_with(end))
    {
        return true;
    }
    let ends = |all: &[&str]| all.iter().any(|end| name.ends_with(end));
    if ends(&[
        ".pem",
        ".key",
        ".p12",
        ".pfx",
        ".jks",
        ".keystore",
        ".kdbx",
        ".ppk",
        ".tfstate",
        ".tfstate.backup",
        ".tfvars",
        ".p8",
    ]) || (name.ends_with(".json")
        && ["service-account", "service_account", "firebase-adminsdk"]
            .iter()
            .any(|one| name.contains(one)))
        || ["id_rsa", "id_ed25519", "id_ecdsa", "id_dsa"]
            .iter()
            .any(|one| name.starts_with(one) && !name.ends_with(".pub"))
        || matches!(
            name,
            ".npmrc"
                | ".netrc"
                | "_netrc"
                | ".pypirc"
                | ".pgpass"
                | ".git-credentials"
                | ".vault-token"
                | ".htpasswd"
                | "credentials"
                | "credentials.json"
                | "credentials.toml"
                | "application_default_credentials.json"
                | "secrets.json"
                | "secrets.yml"
                | "secrets.yaml"
                | "secrets.toml"
                | "local.settings.json"
                | ".dockercfg"
                | ".boto"
                | ".s3cfg"
                | "login data"
                | "hosts.yml"
        )
    {
        return true;
    }
    parts.iter().any(|part| {
        matches!(
            *part,
            ".ssh" | ".aws" | ".gnupg" | ".kube" | ".azure" | "gcloud"
        )
    }) || (path.contains("/proc/") && name == "environ")
        || path.ends_with(".docker/config.json")
}

/// Whether the name could be meant by a pattern of a shell.
fn fits(pattern: &str, name: &str) -> bool {
    let (pattern, name): (Vec<char>, Vec<char>) = (
        pattern.to_lowercase().chars().collect(),
        name.to_lowercase().chars().collect(),
    );
    // A hidden file has to be asked for by its dot.
    if name.first() == Some(&'.') && pattern.first() != Some(&'.') {
        return false;
    }
    // Which places of the name can be reached with the pattern up to here.
    let mut reach = vec![false; name.len() + 1];
    reach[0] = true;
    let mut at = 0;
    while at < pattern.len() {
        let mut next = vec![false; name.len() + 1];
        match pattern[at] {
            '*' => {
                let mut any = false;
                for (n, place) in reach.iter().enumerate() {
                    any |= place;
                    next[n] = any;
                }
            }
            one => {
                let set = one == '[';
                for n in 0..name.len() {
                    // What is in the brackets is not looked at: anything might fit.
                    next[n + 1] = reach[n] && (one == '?' || set || one == name[n]);
                }
                if set {
                    at += pattern[at..]
                        .iter()
                        .position(|one| *one == ']')
                        .unwrap_or(0);
                }
            }
        }
        reach = next;
        at += 1;
    }
    reach[name.len()]
}

impl<'a> Here<'a> {
    pub fn new(root: &'a Root) -> Self {
        Self {
            root,
            scripts: OnceCell::new(),
            secrets: OnceCell::new(),
            aliases: HashMap::new(),
        }
    }

    pub fn with_aliases(mut self, aliases: HashMap<String, String>) -> Self {
        self.aliases = aliases;
        self
    }

    /// The scripts of `package.json` as they are now: the agent may have changed them.
    fn scripts(&self) -> Option<&HashMap<String, String>> {
        self.scripts
            .get_or_init(|| {
                let text = fs::read_to_string(self.root.dir().join("package.json")).ok()?;
                let package: serde_json::Value =
                    serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
                let scripts = package["scripts"].as_object()?;
                Some(
                    scripts
                        .iter()
                        .filter_map(|(name, line)| Some((name.clone(), line.as_str()?.to_owned())))
                        .collect(),
                )
            })
            .as_ref()
    }

    /// Files with keys in this folder.
    fn secrets(&self) -> &[String] {
        self.secrets.get_or_init(|| key_files(self.root.dir()))
    }
}

/// Every file below a folder that may hold keys, as paths from there on.
pub fn key_files(top: &Path) -> Vec<String> {
    let mut found = Vec::new();
    let mut folders = vec![(top.to_owned(), String::new())];
    let mut seen = 0;
    while let Some((folder, path)) = folders.pop() {
        for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
            seen += 1;
            if seen > 100_000 {
                return found;
            }
            let name = entry.file_name().to_string_lossy().into_owned();
            if name == ".git" || name == "node_modules" {
                continue;
            }
            let path = format!("{path}{name}");
            // Not through links.
            if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                folders.push((entry.path(), format!("{path}/")));
            } else if is_secret(&path) {
                found.push(path);
            }
        }
    }
    found
}

#[derive(Debug, Clone, PartialEq)]
enum Place {
    Inside(String),
    /// The folder of the agent itself.
    Top,
    Git,
    Outside,
    Unsure,
}

#[derive(Debug, Clone, PartialEq)]
enum Where {
    /// From the top of the project.
    In(Vec<String>),
    Out,
    Anywhere,
}

#[derive(Clone, Copy, PartialEq)]
enum How {
    Read,
    /// Everything below as well.
    ReadAll,
    Write,
    Delete,
}

struct Judge<'a> {
    policy: &'a Policy,
    here: &'a Here<'a>,
    /// Every folder that the next command may be in.
    /// Whether a `cd` in front of `||` or in brackets counted is never guessed: all of them do.
    wheres: Vec<Where>,
    verdict: Verdict,
    depth: usize,
    /// Some part of the line needs the network.
    network: bool,
}

const NET: &str = "Reaches the internet.";
const INSTALLS: &str = "Installs software from the internet.";
const FETCHES: &str = "Fetches a program from the internet when it is not there, and starts it.";
const STRANGE: &str = "Nobody here knows what this program does.";
const LATER: &str = "Part of it is only known when it runs.";
const CODE: &str = "Runs code that this list cannot look into.";
const LEAVES: &str = "Reaches files outside the folder of the agent.";
const CHANGES: &str = "Changes files in the folder of the agent.";
const DELETES: &str = "Deletes files in the folder of the agent.";
const SYSTEM: &str = "Changes this computer, not only the project.";

/// Runs nothing else, prints, and changes nothing.
const READERS: &[&str] = &[
    "cat",
    "ls",
    "head",
    "tail",
    "wc",
    "grep",
    "egrep",
    "fgrep",
    "rg",
    "sort",
    "uniq",
    "cut",
    "tr",
    "diff",
    "cmp",
    "file",
    "stat",
    "du",
    "tree",
    "basename",
    "dirname",
    "realpath",
    "readlink",
    "nl",
    "od",
    "xxd",
    "hexdump",
    "strings",
    "md5sum",
    "sha1sum",
    "sha256sum",
    "column",
    "comm",
    "fold",
    "rev",
    "tac",
    "jq",
    "bat",
    "dir",
    "type",
    "more",
    "less",
    "findstr",
    "get-content",
    "get-childitem",
    "select-string",
    "get-item",
    "test-path",
    "measure-object",
    "select-object",
    "sort-object",
    "resolve-path",
    "compare-object",
];
/// Say something about this computer, or nothing at all.
const HARMLESS: &[&str] = &[
    "echo",
    "printf",
    "pwd",
    "true",
    "false",
    ":",
    "test",
    "[",
    "date",
    "sleep",
    "exit",
    "whoami",
    "uname",
    "hostname",
    "which",
    "where",
    "seq",
    "write-output",
    "write-host",
    "get-location",
    "get-date",
    "start-sleep",
    "expr",
    "nproc",
    "arch",
    "cls",
    "clear",
    "ver",
];
/// Only the names of files matter to these, not what is in them.
const NAMES_ONLY: &[&str] = &[
    "ls",
    "dir",
    "tree",
    "stat",
    "du",
    "basename",
    "dirname",
    "realpath",
    "readlink",
    "test-path",
    "get-childitem",
    "get-item",
    "resolve-path",
    "rm",
    "del",
    "erase",
    "unlink",
    "remove-item",
    "touch",
    "mkdir",
    "rmdir",
    "rd",
    "test",
    "[",
    "echo",
    "printf",
    "write-output",
    "write-host",
    "find",
    "file",
];
const DELETERS: &[&str] = &[
    "rm",
    "del",
    "erase",
    "rmdir",
    "rd",
    "unlink",
    "shred",
    "remove-item",
];
const WRITERS: &[&str] = &[
    "mkdir",
    "touch",
    "tee",
    "cp",
    "copy",
    "xcopy",
    "robocopy",
    "install",
    "mv",
    "move",
    "ren",
    "rename",
    "truncate",
    "patch",
    "md",
    "new-item",
    "copy-item",
    "move-item",
    "rename-item",
    "set-content",
    "add-content",
    "out-file",
    "tee-object",
    "clear-content",
];
const NETWORK: &[&str] = &[
    "curl",
    "wget",
    "invoke-webrequest",
    "invoke-restmethod",
    "start-bitstransfer",
    "nc",
    "ncat",
    "netcat",
    "socat",
    "ssh",
    "scp",
    "sftp",
    "ftp",
    "tftp",
    "telnet",
    "rsync",
    "ping",
    "dig",
    "nslookup",
    "aria2c",
    "http",
    "https",
    "certutil",
    "bitsadmin",
    "rclone",
];
const INSTALLERS: &[&str] = &[
    "apt",
    "apt-get",
    "brew",
    "dnf",
    "yum",
    "pacman",
    "apk",
    "zypper",
    "snap",
    "flatpak",
    "port",
    "choco",
    "winget",
    "scoop",
    "msiexec",
    "dpkg",
    "rpm",
    "install-module",
    "install-package",
    "gem",
    "pipx",
    "conda",
    "mamba",
    "nvm",
    "rustup",
    "corepack",
    "volta",
    "fnm",
];
const SYSTEMS: &[&str] = &[
    "kill",
    "pkill",
    "killall",
    "taskkill",
    "stop-process",
    "systemctl",
    "service",
    "launchctl",
    "sc",
    "net",
    "netsh",
    "reg",
    "regedit",
    "schtasks",
    "crontab",
    "at",
    "icacls",
    "takeown",
    "setx",
    "chown",
    "mount",
    "umount",
    "defaults",
    "osascript",
    "set-executionpolicy",
    "sysctl",
    "set-itemproperty",
    "new-itemproperty",
    "wmic",
    "useradd",
    "passwd",
];
const RUINOUS: &[&str] = &[
    "mkfs",
    "format",
    "diskpart",
    "fdisk",
    "parted",
    "shutdown",
    "reboot",
    "halt",
    "poweroff",
    "restart-computer",
    "stop-computer",
    "clear-disk",
    "format-volume",
    "vssadmin",
    "bcdedit",
    "cipher",
    "dd",
    "wipefs",
];
/// Give out keys that this computer keeps.
const KEYHOLDERS: &[&str] = &[
    "security",
    "cmdkey",
    "vaultcmd",
    "secret-tool",
    "pass",
    "op",
    "bw",
    "gpg",
    "gpg2",
    "keyctl",
    "kwallet-query",
    "ssh-add",
    "ssh-keygen",
    "get-credential",
    "get-secret",
    "aws-vault",
    "keyring",
];
const AS_ADMIN: &[&str] = &["sudo", "doas", "su", "runas", "pkexec", "gsudo"];
const SHELLS: &[&str] = &["sh", "bash", "zsh", "dash", "ksh", "fish", "ash", "busybox"];
const POWERSHELLS: &[&str] = &["powershell", "pwsh"];
/// They run code that is given to them, or a file with code.
const INTERPRETERS: &[&str] = &[
    "node",
    "nodejs",
    "python",
    "python3",
    "py",
    "ruby",
    "perl",
    "php",
    "lua",
    "deno",
    "bun",
    "osascript",
    "tclsh",
    "rscript",
    "groovy",
    "java",
    "mshta",
    "wscript",
    "cscript",
    "rundll32",
    "regsvr32",
    "awk",
    "gawk",
    "mawk",
    "nawk",
    "vim",
    "vi",
    "nvim",
    "ex",
    "emacs",
    "ed",
    "gdb",
    "invoke-expression",
    "iex",
    "invoke-command",
    "source",
    ".",
    "add-type",
];
/// They start what comes after them.
const WRAPPERS: &[&str] = &[
    "env",
    "nice",
    "nohup",
    "time",
    "timeout",
    "gtimeout",
    "command",
    "builtin",
    "exec",
    "stdbuf",
    "setsid",
    "ionice",
    "winpty",
    "start",
    "start-process",
    "saps",
    "call",
    "watch",
    "xargs",
    "parallel",
    "script",
    "strace",
    "unbuffer",
    "caffeinate",
    "chroot",
    "busybox",
    "cmd-call",
];
/// Settings that a command may be given without changing which program runs.
const PLAIN_SETS: &[&str] = &[
    "CI",
    "NODE_ENV",
    "FORCE_COLOR",
    "NO_COLOR",
    "LANG",
    "LC_ALL",
    "LANGUAGE",
    "TZ",
    "DEBUG",
    "RUST_BACKTRACE",
    "RUST_LOG",
    "PORT",
    "TERM",
    "CLICOLOR",
    "VERBOSE",
];

fn short_name(name: &str) -> &str {
    match name {
        "ri" => "remove-item",
        "gc" => "get-content",
        "gci" => "get-childitem",
        "gi" => "get-item",
        "sls" => "select-string",
        "iwr" => "invoke-webrequest",
        "irm" => "invoke-restmethod",
        "ni" => "new-item",
        "mi" => "move-item",
        "cpi" => "copy-item",
        "rni" => "rename-item",
        "spps" => "stop-process",
        "icm" => "invoke-command",
        "ac" => "add-content",
        "clc" => "clear-content",
        "sl" | "set-location" | "chdir" => "cd",
        "push-location" => "pushd",
        other => other,
    }
}

/// `C:\Program Files\Git\bin\GIT.EXE` is `git`.
fn name_of(text: &str) -> String {
    let last = text.rsplit(['/', '\\']).next().unwrap_or(text);
    let last = last.trim_end_matches(['.', ' ']).to_lowercase();
    let last = [".exe", ".cmd", ".bat", ".com", ".ps1"]
        .iter()
        .find_map(|end| last.strip_suffix(end))
        .unwrap_or(&last);
    short_name(last).to_owned()
}

fn is_option(word: &Word) -> bool {
    word.text.starts_with('-') && word.text.len() > 1
}

/// PowerShell takes any beginning of a name that is clear.
fn begins(text: &str, whole: &str, least: usize) -> bool {
    let text = text.to_lowercase();
    let text = text.trim_start_matches(['-', '/', '–']);
    text.len() >= least && whole.starts_with(text)
}

/// What `-EncodedCommand` carries.
fn decoded(text: &str) -> Option<String> {
    let mut bytes = Vec::new();
    let (mut store, mut bits) = (0u32, 0);
    for one in text.trim_end_matches('=').bytes() {
        let value = match one {
            b'A'..=b'Z' => one - b'A',
            b'a'..=b'z' => one - b'a' + 26,
            b'0'..=b'9' => one - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return None,
        };
        store = (store << 6) | u32::from(value);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            bytes.push((store >> bits) as u8);
            store &= (1 << bits) - 1;
        }
    }
    let (pairs, rest) = bytes.as_chunks::<2>();
    let units: Vec<u16> = pairs.iter().map(|pair| u16::from_le_bytes(*pair)).collect();
    rest.is_empty()
        .then(|| String::from_utf16(&units).ok())
        .flatten()
}

/// So that words can go through a shell once more and come out the same.
fn quoted(words: &[Word]) -> String {
    words
        .iter()
        .map(|word| format!("'{}'", word.text.replace('\'', "'\\''")))
        .collect::<Vec<_>>()
        .join(" ")
}

impl Judge<'_> {
    fn say(&mut self, verdict: Verdict) {
        if verdict.rank() > self.verdict.rank() {
            self.verdict = verdict;
        } else if let (Verdict::Ask { risk: all, .. }, Verdict::Ask { risk, .. }) =
            (&mut self.verdict, &verdict)
            && verdict.rank() == 2
            && !all.contains(risk.as_str())
            && all.len() < 400
        {
            all.push(' ');
            all.push_str(risk);
        }
    }

    fn ask(&mut self, risk: &str) {
        self.network |= [NET, INSTALLS, FETCHES].contains(&risk);
        self.say(Verdict::Ask {
            risk: risk.into(),
            inside: false,
        });
    }

    fn ask_inside(&mut self, risk: &str) {
        self.say(Verdict::Ask {
            risk: risk.into(),
            inside: true,
        });
    }

    fn never(&mut self, why: &str) {
        self.say(Verdict::Never { why: why.into() });
    }

    fn line(&mut self, text: &str, shell: Shell) {
        self.depth += 1;
        if self.depth > 8 {
            self.depth -= 1;
            return self.ask("One command starts another one too many times.");
        }
        let line = cut(text, shell);
        for doubt in &line.doubts {
            self.ask(doubt);
        }
        if !line.doubts.is_empty() {
            self.smell(text);
        }
        for command in &line.commands {
            self.simple(command, shell);
        }
        self.depth -= 1;
    }

    /// For a line that could not be cut for sure: words that have no business in it, wherever they are.
    fn smell(&mut self, text: &str) {
        let text = text.to_lowercase();
        let words: Vec<&str> = text
            .split(|one: char| !(one.is_alphanumeric() || matches!(one, '-' | '_' | '.')))
            .filter(|word| !word.is_empty())
            .collect();
        let mut git = false;
        for word in &words {
            git |= matches!(*word, "git" | "git.exe");
            if git
                && matches!(
                    *word,
                    "push" | "send-pack" | "filter-branch" | "filter-repo"
                )
            {
                self.never("Agents do not push or rewrite history. Write the command in a simpler way if this was not meant.");
            }
        }
        if words.iter().any(|word| is_secret(word)) {
            self.never("Agents do not read files with keys.");
        }
    }

    /// Where `text` leads from one folder.
    fn from(&self, base: &[String], word: &Word, shell: Shell) -> Place {
        if word.home {
            return Place::Outside;
        }
        let slashed = cfg!(windows) || shell != Shell::Sh;
        let text = if slashed {
            word.text.replace('\\', "/")
        } else {
            word.text.clone()
        };
        if word.open {
            // `$X/../..` or `/etc/$X`: the part that is known may be enough.
            let known = text.split(['$', '%', '{', '!']).next().unwrap_or_default();
            if known.starts_with('/') && !self.is_ours(known) {
                return Place::Outside;
            }
            return Place::Unsure;
        }
        let absolute = text.starts_with('/') || text.as_bytes().get(1) == Some(&b':');
        let (mut at, rest): (Vec<String>, String) = if absolute {
            match self.below(&text) {
                Some(rest) => (Vec::new(), rest),
                None => return Place::Outside,
            }
        } else {
            (base.to_vec(), text)
        };
        let mut patterns = false;
        for part in rest.split('/') {
            match part {
                "" | "." => {}
                ".." => {
                    // Up from a link leads to somewhere else than the letters say.
                    let here = self.here.root.dir().join(at.iter().collect::<PathBuf>());
                    if patterns || fs::symlink_metadata(&here).is_ok_and(|one| one.is_symlink()) {
                        return Place::Unsure;
                    }
                    if at.pop().is_none() {
                        return Place::Outside;
                    }
                }
                part if cfg!(windows) && part.ends_with(['.', ' ']) => return Place::Unsure,
                part => {
                    if word.glob && part.contains(['*', '?', '[']) {
                        if part.starts_with('.') || shell != Shell::Sh {
                            return Place::Unsure;
                        }
                        patterns = true;
                    }
                    at.push(part.to_owned());
                }
            }
        }
        if at.is_empty() {
            return Place::Top;
        }
        let known: Vec<&str> = at
            .iter()
            .map(String::as_str)
            .take_while(|part| !(patterns && part.contains(['*', '?', '['])))
            .collect();
        if known.is_empty() {
            return Place::Inside(at.join("/"));
        }
        let known = known.join("/");
        let place = self.here.root.place(&known).and_then(|place| {
            // The thing itself may be a link to somewhere else.
            if fs::symlink_metadata(&place).is_ok() {
                self.here.root.real(&known)?;
            }
            Ok(())
        });
        match place {
            Ok(()) => Place::Inside(at.join("/")),
            Err(error) if error.code == ErrorCode::NotAllowed => Place::Git,
            Err(error) if error.code == ErrorCode::NotFound => Place::Inside(at.join("/")),
            Err(error) if error.code == ErrorCode::Outside => Place::Outside,
            Err(_) => Place::Unsure,
        }
    }

    fn is_ours(&self, text: &str) -> bool {
        self.below(text).is_some()
    }

    /// An absolute path from the folder of the agent on, when it is in there by its letters.
    fn below(&self, text: &str) -> Option<String> {
        let mut parts: Vec<&str> = Vec::new();
        for part in text.split('/') {
            match part {
                "" | "." => {}
                ".." => drop(parts.pop()),
                part => parts.push(part),
            }
        }
        if text.starts_with("//") {
            return None;
        }
        let mut path = parts.join("/");
        if cfg!(windows) {
            // `/c/Users` is what Git Bash calls `C:/Users`.
            if text.starts_with('/') && parts.first().is_some_and(|one| one.len() == 1) {
                path.insert(1, ':');
            } else if text.starts_with('/') {
                return None;
            }
        }
        let root = self.here.root.dir().to_string_lossy().replace('\\', "/");
        let root = root.trim_matches('/');
        let same = if cfg!(target_os = "linux") {
            path.starts_with(root)
        } else {
            path.get(..root.len())
                .is_some_and(|start| start.to_lowercase() == root.to_lowercase())
        };
        let rest = same.then(|| path.get(root.len()..)).flatten()?;
        (rest.is_empty() || rest.starts_with('/')).then(|| rest.trim_start_matches('/').to_owned())
    }

    fn places(&self, word: &Word, shell: Shell) -> Vec<Place> {
        let mut words = vec![word.clone()];
        // A list, for PowerShell.
        if shell == Shell::PowerShell && word.text.contains(',') {
            words.extend(word.text.split(',').map(|text| Word {
                text: text.into(),
                ..word.clone()
            }));
        }
        let mut all = Vec::new();
        for base in &self.wheres {
            for word in &words {
                all.push(match base {
                    Where::In(base) => self.from(base, word, shell),
                    // The way back in is not followed.
                    Where::Out => Place::Outside,
                    Where::Anywhere => match self.from(&[], word, shell) {
                        Place::Outside => Place::Outside,
                        _ => Place::Unsure,
                    },
                });
            }
        }
        all
    }

    fn touch(&mut self, word: &Word, how: How, shell: Shell) {
        if !matches!(how, How::Delete) {
            self.keys(word);
        }
        for place in self.places(word, shell) {
            if let Place::Inside(path) = &place
                && !word.glob
                && self.is_other_name(path)
            {
                self.never("Agents do not read files with keys.");
            }
            match (place, how) {
                (Place::Outside, How::Delete) => {
                    self.never("Agents delete nothing outside their own folder.");
                }
                (Place::Outside, How::Write) => {
                    self.never("Agents write nothing outside their own folder.");
                }
                (Place::Outside, _) => self.ask(LEAVES),
                (Place::Git, How::Write | How::Delete) => {
                    self.never("The folder of git is left alone.");
                }
                (Place::Git, _) => self.ask("Looks into the folder of git."),
                (Place::Top, How::Delete) => {
                    self.never("That would delete everything the agent has.");
                }
                (Place::Unsure, _) => self.ask(LATER),
                (Place::Inside(_), How::Delete) => self.ask_inside(DELETES),
                (Place::Top, How::ReadAll) => self.keys_below(""),
                (Place::Inside(path), How::ReadAll) => self.keys_below(&path),
                (Place::Inside(path), How::Read | How::Write) if word.glob => self.keys_fit(&path),
                _ => {}
            }
        }
    }

    /// Whether a file with keys has this name too: by a link, or by the short names of Windows, where `ENV~1` is `.env`.
    fn is_other_name(&self, path: &str) -> bool {
        let root = self.here.root;
        root.real(path).is_ok_and(|real| {
            let real = real.strip_prefix(root.dir()).unwrap_or(&real);
            is_secret(&real.to_string_lossy())
        })
    }

    /// Every part of a word that may name a file: `-d@.env`, `--file=.env`, `HEAD:.env`.
    fn keys(&mut self, word: &Word) {
        let pieces = word.text.split([
            '=', '@', ':', ',', ' ', '"', '\'', '(', ')', ';', '\n', '|', '<', '>',
        ]);
        if is_secret(&word.text) || pieces.into_iter().any(is_secret) {
            self.never("Agents do not read files with keys.");
        }
    }

    fn keys_below(&mut self, path: &str) {
        let folder = format!("{path}/");
        let there = self.here.secrets().iter().any(|secret| {
            path.is_empty()
                || secret == path
                || secret.starts_with(&folder)
                || path.contains(['*', '?', '['])
        });
        if there {
            self.never("There is a file with keys in there. Name the files or folders without it.");
        }
    }

    fn keys_fit(&mut self, path: &str) {
        let wanted: Vec<&str> = path.split('/').collect();
        let there = self.here.secrets().iter().any(|secret| {
            let parts: Vec<&str> = secret.split('/').collect();
            parts.len() == wanted.len()
                && wanted.iter().zip(&parts).all(|(one, name)| fits(one, name))
        });
        if there {
            self.never("There is a file with keys among those. Name the files without it.");
        }
    }

    fn simple(&mut self, command: &Simple, shell: Shell) {
        let before = std::mem::replace(&mut self.verdict, Verdict::Run);
        for (name, value) in &command.sets {
            self.keys(value);
            if !PLAIN_SETS.contains(&name.as_str()) {
                self.ask("Changes a setting that programs listen to.");
            }
        }
        for word in &command.into {
            let text = word.text.to_lowercase();
            if text != "/dev/null"
                && !(shell != Shell::Sh && matches!(text.as_str(), "nul" | "$null" | "$"))
            {
                self.touch(word, How::Write, shell);
                if word.glob {
                    self.ask(LATER);
                }
            }
        }
        for word in &command.from {
            self.touch(word, How::Read, shell);
        }
        if let Some((first, args)) = command.words.split_first() {
            self.program(first, args, command.piped, shell);
            self.rules(&command.words);
        }
        let mine = std::mem::replace(&mut self.verdict, before);
        self.say(mine);
    }

    fn rules(&mut self, words: &[Word]) {
        let mut names: Vec<String> = words.iter().map(|word| word.text.to_lowercase()).collect();
        names[0] = name_of(&names[0]);
        let has = |all: &[Vec<String>]| {
            all.iter().any(|rule| {
                names.len() >= rule.len()
                    && rule.iter().zip(&names).all(|(wanted, name)| wanted == name)
            })
        };
        if has(&self.policy.never) {
            self.never("The rules of this project forbid it.");
        } else if has(&self.policy.ask) {
            self.ask("The rules of this project want you to be asked.");
        } else if self.verdict.rank() < 3
            && !words.iter().any(|word| word.open)
            && has(&self.policy.run)
        {
            self.verdict = Verdict::Run;
        }
    }

    fn program(&mut self, first: &Word, args: &[Word], piped: bool, shell: Shell) {
        if first.open || first.glob || first.home || first.text.is_empty() {
            self.ask(LATER);
            // It may turn out to be nothing at all.
            if let Some((first, rest)) = args.split_first().filter(|_| first.open) {
                self.program(first, rest, piped, shell);
            }
        }
        if first.text.contains(['/', '\\']) {
            self.ask("Starts a program by its path instead of its name.");
        }
        let name = name_of(&first.text);
        let name = name.as_str();
        let has = |all: &[&str]| all.contains(&name);
        if !has(HARMLESS) && args.iter().any(|word| word.open) {
            self.ask(LATER);
        }
        // For a search, the first word is what is looked for.
        let search = matches!(
            name,
            "grep" | "egrep" | "fgrep" | "rg" | "findstr" | "select-string" | "jq"
        );
        let skip = usize::from(
            search
                && !args.iter().any(|one| {
                    // The pattern may stand in an option, also together with others: `-ine=`.
                    let text = one.text.as_str();
                    let short = is_option(one) && !text.starts_with("--");
                    let windows = matches!(name, "findstr" | "select-string");
                    text.starts_with("--reg")
                        || text.starts_with("--fi")
                        || text.starts_with("--from-f")
                        || (short && !windows && text.contains(['e', 'f']))
                        || (short && windows && text.len() > 2)
                        || (windows
                            && ["/c:", "/g:"]
                                .iter()
                                .any(|one| text.to_lowercase().starts_with(one)))
                }),
        );
        let looked_for = args.iter().position(|one| !is_option(one));
        if !has(NAMES_ONLY) {
            for (n, word) in args.iter().enumerate() {
                if skip == 0 || Some(n) != looked_for {
                    self.keys(word);
                }
            }
        }
        if has(AS_ADMIN) {
            return self.never("Agents do nothing as administrator.");
        }
        if has(RUINOUS) || name.starts_with("mkfs") {
            return self.never("That can ruin this computer.");
        }
        if has(KEYHOLDERS) {
            return self.never("Agents do not ask this computer for keys.");
        }
        match name {
            "cd" | "pushd" => self.go(args, shell),
            "popd" => {}
            "git" => self.git(args, shell),
            "gh" | "glab" | "hub" => match args.first().map(|one| one.text.as_str()) {
                Some("--version") => {}
                Some("pr" | "issue" | "run" | "release")
                    if args.get(1).is_some_and(|one| {
                        matches!(
                            one.text.as_str(),
                            "list" | "view" | "diff" | "checks" | "status"
                        )
                    }) =>
                {
                    self.ask(NET);
                }
                _ => self.never("Agents publish nothing and change nothing on other computers."),
            },
            "npm" | "pnpm" | "yarn" | "bun" if !args.is_empty() => self.packages(name, args),
            "npm" | "pnpm" | "yarn" => self.ask(INSTALLS),
            "npx" | "bunx" | "pnpx" | "uvx" => {
                self.ask(FETCHES);
                self.inner(args, &["-p", "--package", "-c", "--call"], shell);
            }
            "cargo" => self.cargo(args),
            "go" => match args.first().map(|one| one.text.as_str()) {
                Some("test" | "vet" | "build" | "version" | "fmt" | "list" | "doc") => {
                    let odd = ["-exec", "-toolexec", "-o", "-vettool"];
                    if args.iter().any(|one| {
                        let text = one.text.replacen("--", "-", 1);
                        odd.iter()
                            .any(|name| text == *name || text.starts_with(&format!("{name}=")))
                    }) {
                        self.ask(CODE);
                    }
                }
                Some("get" | "install" | "mod") => self.ask(INSTALLS),
                _ => self.ask(CODE),
            },
            "pytest" | "jest" | "vitest" | "mocha" | "eslint" | "tsc" | "prettier" | "ruff"
            | "mypy" | "flake8" | "black" | "rustfmt" | "gofmt" => {
                for word in args {
                    self.option_path(word, shell);
                }
            }
            "dotnet" | "mvn" | "gradle" | "mix" | "dart" | "flutter" | "swift"
                if args.first().is_some_and(|one| one.text == "test") =>
            {
                for word in &args[1..] {
                    self.option_path(word, shell);
                }
            }
            "pip" | "pip3" | "uv" | "poetry" | "bundle" | "composer" => self.ask(INSTALLS),
            "docker" | "podman" | "kubectl" | "terraform" | "aws" | "gcloud" | "az" | "vercel"
            | "netlify" | "wrangler" | "fly" | "heroku" | "firebase" | "twine" => {
                let bad = [
                    "push", "publish", "deploy", "apply", "destroy", "delete", "upload", "release",
                ];
                if args
                    .iter()
                    .any(|one| bad.contains(&one.text.to_lowercase().as_str()))
                {
                    self.never("Agents publish nothing and change nothing on other computers.");
                }
                self.ask("Works on other computers or outside the folder of the agent.");
            }
            "find" => self.find(args, shell),
            "sed" => {
                let writes = args.iter().any(|one| {
                    one.text.starts_with("--in-place")
                        || (is_option(one) && !one.text.starts_with("--") && one.text.contains('i'))
                });
                // `w` and `e` in a script write files and run programs.
                let script = args.iter().find(|one| !is_option(one));
                let plain = script.is_none_or(|one| {
                    let text = one.text.as_str();
                    text.chars().all(|one| {
                        one.is_ascii_digit() || matches!(one, ',' | 'p' | 'd' | '$' | 'q')
                    }) || (text.starts_with("s/")
                        && text.matches('/').count() == 3
                        && text.rsplit('/').next().is_some_and(|end| {
                            end.chars()
                                .all(|one| matches!(one, 'g' | 'i' | 'p' | '0'..='9'))
                        }))
                });
                if !plain
                    || args.iter().any(|one| {
                        (is_option(one)
                            && !one.text.starts_with("--")
                            && one.text.contains(['e', 'f']))
                            || one.text.starts_with("--e")
                            || one.text.starts_with("--f")
                    })
                {
                    self.ask(CODE);
                }
                let how = if writes { How::Write } else { How::Read };
                let mut files = args.iter().filter(|one| !is_option(one)).skip(1).peekable();
                if writes && files.peek().is_some() {
                    self.ask_inside(CHANGES);
                }
                for word in files {
                    self.touch(word, how, shell);
                }
            }
            "chmod" | "attrib" => {
                for word in args.iter().filter(|one| !is_option(one)).skip(1) {
                    self.touch(word, How::Write, shell);
                }
                self.ask_inside("Changes who may use a file.");
            }
            "ln" | "mklink" => {
                self.ask("Makes a link, which may lead out of the folder of the agent.")
            }
            "tar" | "zip" | "unzip" | "gzip" | "gunzip" | "7z" | "expand-archive"
            | "compress-archive" => {
                for word in args.iter().filter(|one| !is_option(one)) {
                    self.touch(word, How::ReadAll, shell);
                    self.touch(word, How::Write, shell);
                }
                self.ask("Packs or unpacks files.");
            }
            "eval" => {
                let text: Vec<&str> = args.iter().map(|one| one.text.as_str()).collect();
                self.ask(CODE);
                self.line(&text.join(" "), Shell::Sh);
            }
            "invoke-expression" | "iex" => {
                let text: Vec<&str> = args.iter().map(|one| one.text.as_str()).collect();
                self.ask(CODE);
                self.line(&text.join(" "), Shell::PowerShell);
            }
            "cmd" => self.cmd(args),
            "make" | "just" | "task" | "rake" | "gradlew" | "mvnw" | "gradle" | "mvn" => {
                self.ask(CODE)
            }
            _ if has(SHELLS) => self.shell(args, shell),
            _ if has(POWERSHELLS) => self.powershell(args),
            _ if has(WRAPPERS) => self.wrapped(name, args, piped, shell),
            _ if has(INTERPRETERS) => self.interpreter(name, args, shell),
            _ if has(HARMLESS) => {
                let sets = args
                    .iter()
                    .any(|one| one.text.starts_with("-s") || one.text.starts_with("--s"));
                if (name == "date" && sets) || (name == "hostname" && !args.is_empty()) {
                    self.ask(SYSTEM);
                }
                // `test -v 'a[$(...)]'` runs what is in there, quotes or not.
                if !matches!(name, "echo" | "write-output" | "write-host")
                    && args
                        .iter()
                        .any(|one| one.text.contains(['`', '$']) && !one.open)
                {
                    self.ask(CODE);
                    for word in args {
                        self.smell(&word.text);
                    }
                }
            }
            _ if has(READERS) => self.reader(name, args, skip == 1, shell),
            _ if has(DELETERS) => {
                let mut any = false;
                for word in args {
                    let slash =
                        shell != Shell::Sh && word.text.starts_with('/') && word.text.len() <= 3;
                    if is_option(word) || slash {
                        if name == "shred" {
                            self.ask(CODE);
                        }
                        continue;
                    }
                    any = true;
                    self.touch(word, How::Delete, shell);
                }
                if !any {
                    self.ask(if piped { LATER } else { DELETES });
                }
            }
            _ if has(WRITERS) => {
                let all = matches!(name, "cp" | "copy-item" | "xcopy" | "robocopy")
                    && args.iter().any(is_option);
                let moves = matches!(
                    name,
                    "mv" | "move" | "move-item" | "ren" | "rename" | "rename-item"
                );
                let files: Vec<&Word> = args.iter().filter(|one| !is_option(one)).collect();
                for (n, word) in files.iter().enumerate() {
                    let last = n + 1 == files.len();
                    let copies = matches!(
                        name,
                        "cp" | "copy" | "xcopy" | "robocopy" | "install" | "copy-item"
                    );
                    if copies && !last {
                        self.touch(word, if all { How::ReadAll } else { How::Read }, shell);
                    } else {
                        self.touch(word, How::Write, shell);
                    }
                    if moves && !last && self.places(word, shell).contains(&Place::Top) {
                        self.never("That would move everything the agent has.");
                    }
                }
                // `-t folder` and the like turn the order around.
                for word in args.iter().filter(|one| is_option(one)) {
                    self.option_path(word, shell);
                    if word.text.starts_with("-t") || word.text.starts_with("--t") {
                        self.ask(LATER);
                    }
                }
                if name == "patch" {
                    self.ask(CHANGES);
                }
            }
            _ if has(NETWORK) => {
                for word in args {
                    self.option_path(word, shell);
                }
                self.ask(NET);
            }
            _ if has(INSTALLERS) => self.ask(INSTALLS),
            _ if has(SYSTEMS) => self.ask(SYSTEM),
            _ if args.len() == 1
                && matches!(args[0].text.as_str(), "--version" | "--help")
                && !first.text.contains(['/', '\\']) =>
            {
                self.ask_inside(STRANGE)
            }
            _ => self.ask(STRANGE),
        }
    }

    /// `--out=../x` and `../x`: something that may be a path, in a word that may be something else.
    fn option_path(&mut self, word: &Word, shell: Shell) {
        let value = match word.text.split_once('=') {
            Some((_, value)) if is_option(word) => value,
            _ if is_option(word) => return,
            _ => &word.text,
        };
        let word = Word {
            text: value.into(),
            ..word.clone()
        };
        if self
            .places(&word, shell)
            .iter()
            .any(|place| matches!(place, Place::Outside))
        {
            self.ask(LEAVES);
        }
    }

    fn go(&mut self, args: &[Word], shell: Shell) {
        let to = args
            .iter()
            .find(|one| !is_option(one) && !one.text.eq_ignore_ascii_case("/d"));
        let mut more = Vec::new();
        match to {
            // Home.
            None => more.push(Where::Out),
            Some(to) if to.glob || to.text == "-" || self.wheres.len() > 12 => {
                more.push(Where::Anywhere);
            }
            Some(to) => more.extend(self.places(to, shell).into_iter().map(|place| match place {
                Place::Inside(path) => Where::In(path.split('/').map(str::to_owned).collect()),
                Place::Top => Where::In(Vec::new()),
                Place::Outside => Where::Out,
                Place::Git | Place::Unsure => Where::Anywhere,
            })),
        }
        for one in more {
            if !matches!(one, Where::In(_)) {
                self.ask(LEAVES);
            }
            if !self.wheres.contains(&one) {
                self.wheres.push(one);
            }
        }
    }

    fn reader(&mut self, name: &str, args: &[Word], search: bool, shell: Shell) {
        let looked_for = args.iter().position(|one| !is_option(one));
        let short = |letters: &[char]| {
            args.iter().any(|one| {
                is_option(one) && !one.text.starts_with("--") && one.text.contains(letters)
            })
        };
        let long = |start: &str| {
            args.iter()
                .any(|one| one.text.to_lowercase().starts_with(start))
        };
        let all = match name {
            "rg" | "tree" => true,
            "grep" | "egrep" | "fgrep" => {
                short(&['r', 'R'])
                    || long("--rec")
                    || long("--dere")
                    || long("--directories")
                    || short(&['d'])
            }
            "findstr" => long("/s"),
            // Of two folders it shows every file.
            "diff" => true,
            _ => false,
        } && name != "tree";
        // The few of them that can write a file or start a program.
        let odd = match name {
            "sort" => {
                short(&['o', 'T'])
                    || long("--o")
                    || long("--comp")
                    || long("--files0")
                    || long("--temp")
            }
            "rg" => long("--pre") || long("--hostname-bin") || long("--search-zip"),
            "tree" => short(&['o']) || long("--fromf") || long("--fromt"),
            "bat" | "less" | "more" => {
                args.iter().any(|one| one.text.starts_with('+'))
                    || long("--pager")
                    || short(&['o', 'O'])
                    || long("--log")
            }
            "file" => short(&['f', 'm', 'C']) || long("--files-from"),
            "uniq" | "xxd" if short(&['r']) => true,
            "uniq" | "xxd" => args.iter().filter(|one| !is_option(one)).count() > 1,
            "wc" | "du" | "cut" => long("--files0-from"),
            _ => false,
        };
        if odd {
            self.ask("This option can write files or start programs.");
        }
        let mut any = false;
        for (n, word) in args.iter().enumerate() {
            let slash = shell != Shell::Sh && word.text.starts_with('/') && word.text.len() <= 3;
            if (search && Some(n) == looked_for) || slash {
                continue;
            }
            if is_option(word) {
                self.option_path(word, shell);
                continue;
            }
            any = true;
            if NAMES_ONLY.contains(&name) {
                let word = word.clone();
                if self
                    .places(&word, shell)
                    .iter()
                    .any(|place| matches!(place, Place::Outside | Place::Unsure))
                {
                    self.ask(LEAVES);
                }
            } else {
                self.touch(word, if all { How::ReadAll } else { How::Read }, shell);
            }
        }
        if all && !any {
            self.touch(&Word::plain("."), How::ReadAll, shell);
        }
    }

    fn find(&mut self, args: &[Word], shell: Shell) {
        let starts: Vec<Word> = args
            .iter()
            .take_while(|one| !is_option(one) && !matches!(one.text.as_str(), "(" | "!"))
            .cloned()
            .collect();
        let starts = if starts.is_empty() {
            vec![Word::plain(".")]
        } else {
            starts
        };
        for start in &starts {
            if self
                .places(start, shell)
                .iter()
                .any(|place| matches!(place, Place::Outside | Place::Unsure))
            {
                self.ask(LEAVES);
            }
        }
        let mut at = 0;
        while let Some(word) = args.get(at) {
            at += 1;
            match word.text.as_str() {
                "-delete" => {
                    for start in &starts {
                        let some = Word {
                            text: format!("{}/found", start.text),
                            ..start.clone()
                        };
                        self.touch(&some, How::Delete, shell);
                    }
                }
                "-exec" | "-execdir" | "-ok" | "-okdir" => {
                    let inner: Vec<Word> = args[at..]
                        .iter()
                        .take_while(|one| !matches!(one.text.as_str(), ";" | "+"))
                        .cloned()
                        .collect();
                    at += inner.len();
                    for start in &starts {
                        let inner: Vec<Word> = inner
                            .iter()
                            .map(|one| {
                                let text = one.text.replace("{}", &format!("{}/found", start.text));
                                Word {
                                    text,
                                    home: start.home && one.text.starts_with("{}"),
                                    ..one.clone()
                                }
                            })
                            .collect();
                        if let Some((first, rest)) = inner.split_first() {
                            // Its files are whatever is found, so also the ones with keys.
                            // Copied or moved, they would have a name that nobody knows.
                            if !NAMES_ONLY.contains(&name_of(&first.text).as_str()) {
                                self.touch(start, How::ReadAll, shell);
                            }
                            self.program(first, rest, false, shell);
                        }
                    }
                }
                "-fprint" | "-fprint0" | "-fprintf" | "-fls" | "-files0-from" => {
                    self.ask("This option can write files or start programs.");
                }
                _ => {}
            }
        }
    }

    /// What comes after the options is a command of its own. `valued` options take the next word along.
    fn inner(&mut self, args: &[Word], valued: &[&str], shell: Shell) {
        let mut at = 0;
        while let Some(word) = args.get(at) {
            if word.text == "--" {
                at += 1;
                break;
            }
            if !is_option(word) {
                break;
            }
            at += if valued.contains(&word.text.as_str()) {
                2
            } else {
                1
            };
        }
        if let Some((first, rest)) = args.get(at..).and_then(<[Word]>::split_first) {
            self.program(first, rest, false, shell);
        }
    }

    fn wrapped(&mut self, name: &str, args: &[Word], piped: bool, shell: Shell) {
        match name {
            "time" | "command" | "nice" | "nohup" | "caffeinate" | "winpty" | "call" => {
                let look = name == "command"
                    && args
                        .first()
                        .is_some_and(|one| matches!(one.text.as_str(), "-v" | "-V"));
                if !look {
                    self.inner(args, &["-n"], shell);
                }
            }
            "timeout" | "gtimeout" => {
                let at = args
                    .iter()
                    .position(|one| one.text.starts_with(|one: char| one.is_ascii_digit()));
                self.inner(at.map_or(args, |at| &args[at + 1..]), &[], shell);
                if at.is_none() {
                    self.ask(STRANGE);
                }
            }
            "env" => {
                let mut rest = args;
                while let Some((first, more)) = rest.split_first() {
                    if let Some((set, _)) = first.text.split_once('=').filter(|_| !is_option(first))
                    {
                        if !PLAIN_SETS.contains(&set) {
                            self.ask("Changes a setting that programs listen to.");
                        }
                    } else if is_option(first) {
                        self.ask("Changes a setting that programs listen to.");
                        // `-S` carries a whole command in one word.
                        if first.text.starts_with("-S") || first.text.starts_with("--split") {
                            let text: Vec<&str> =
                                rest.iter().map(|one| one.text.as_str()).collect();
                            let text = text.join(" ");
                            let text = text
                                .trim_start_matches("--split-string")
                                .trim_start_matches("-S")
                                .trim_start_matches('=');
                            return self.line(text, Shell::Sh);
                        }
                        if matches!(first.text.as_str(), "-u" | "-C" | "--unset" | "--chdir") {
                            rest = more.get(1..).unwrap_or_default();
                            self.wheres.push(Where::Anywhere);
                            continue;
                        }
                    } else {
                        return self.program(first, more, piped, shell);
                    }
                    rest = more;
                }
            }
            "xargs" | "parallel" => {
                self.ask("Runs a program on words that another one prints.");
                let taken = [
                    "-I",
                    "-n",
                    "-P",
                    "-L",
                    "-d",
                    "-a",
                    "-E",
                    "-s",
                    "-j",
                    "--max-args",
                    "--max-procs",
                    "--delimiter",
                ];
                let mut words = args.to_vec();
                words.push(Word {
                    open: true,
                    text: "$".into(),
                    ..Word::default()
                });
                self.inner(&words, &taken, shell);
            }
            "start" | "start-process" | "saps" => {
                self.ask("Starts a program that goes on by itself.");
                let words: Vec<Word> = args
                    .iter()
                    .filter(|one| !(one.text.is_empty() || one.text.starts_with('/')))
                    .cloned()
                    .collect();
                self.inner(&words, &[], shell);
                if name != "start" {
                    // `-FilePath git -ArgumentList push`
                    let all: Vec<&str> = args
                        .iter()
                        .filter(|one| !is_option(one))
                        .flat_map(|one| one.text.split([',', ' ']))
                        .collect();
                    self.line(&all.join(" "), Shell::PowerShell);
                }
            }
            _ => {
                self.ask("Starts another program in an unusual way.");
                // Which of the words is the program is not known for sure, so every one of them might be.
                for at in 0..args.len().min(6) {
                    if !is_option(&args[at]) {
                        let before = self.verdict.clone();
                        self.program(&args[at], &args[at + 1..], piped, shell);
                        if self.verdict.rank() < 3 {
                            self.verdict = before;
                        }
                    }
                }
            }
        }
    }

    fn shell(&mut self, args: &[Word], shell: Shell) {
        self.ask(CODE);
        let mut at = 0;
        while let Some(word) = args.get(at) {
            at += 1;
            let text = word.text.as_str();
            // `-c`, `-lc`, `-ec`
            if text.starts_with('-') && !text.starts_with("--") && text.contains('c') {
                let line = args[at..].iter().find(|one| !is_option(one));
                if let Some(line) = line {
                    self.line(&line.text, Shell::Sh);
                }
                return;
            }
            if !is_option(word) && !word.text.starts_with('+') {
                self.option_path(word, shell);
                return;
            }
        }
    }

    fn cmd(&mut self, args: &[Word]) {
        self.ask(CODE);
        let at = args.iter().position(|one| {
            let text = one.text.to_lowercase().replace("//", "/");
            text.starts_with("/c") || text.starts_with("/k") || text.starts_with("/r")
        });
        if let Some(at) = at {
            let mut text: Vec<&str> = args[at..].iter().map(|one| one.text.as_str()).collect();
            text[0] = text[0].trim_start_matches('/').get(1..).unwrap_or_default();
            let text = text.join(" ");
            // The outer quotes are gone or not, depending on what is inside. Both are looked at.
            self.line(&text, Shell::Cmd);
            if text.contains('"') {
                self.line(&text.replace('"', ""), Shell::Cmd);
            }
        }
    }

    fn powershell(&mut self, args: &[Word]) {
        self.ask(CODE);
        let mut at = 0;
        while let Some(word) = args.get(at) {
            at += 1;
            let rest = || {
                args[at..]
                    .iter()
                    .map(|one| one.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" ")
            };
            let text = word.text.as_str();
            if !text.starts_with(['-', '/', '–']) {
                // Without a name, the rest is a command.
                let all: Vec<&str> = args[at - 1..].iter().map(|one| one.text.as_str()).collect();
                return self.line(&all.join(" "), Shell::PowerShell);
            }
            if text.eq_ignore_ascii_case("-ec") || begins(text, "encodedcommand", 1) {
                match args.get(at).and_then(|one| decoded(&one.text)) {
                    Some(line) => self.line(&line, Shell::PowerShell),
                    None => self.never("It hides what it runs."),
                }
                return;
            }
            if begins(text, "command", 1)
                || begins(text, "commandwithargs", 8)
                || text.eq_ignore_ascii_case("-cwa")
            {
                let line = rest();
                return self.line(&line, Shell::PowerShell);
            }
            if begins(text, "file", 1) {
                return;
            }
            // `-ExecutionPolicy Bypass` and its like take a word along.
            if [
                "executionpolicy",
                "ep",
                "ex",
                "version",
                "windowstyle",
                "workingdirectory",
                "wd",
                "configurationname",
                "inputformat",
                "outputformat",
                "psconsolefile",
                "custompipename",
                "settingsfile",
            ]
            .iter()
            .any(|name| begins(text, name, 1))
            {
                at += 1;
            }
        }
    }

    fn interpreter(&mut self, name: &str, args: &[Word], shell: Shell) {
        if args.len() == 1 && matches!(args[0].text.as_str(), "--version" | "-v" | "-V") {
            return;
        }
        // What is in the code itself is still read, as far as words go.
        for word in args {
            self.smell(&word.text);
        }
        let texts: Vec<&str> = args.iter().map(|one| one.text.as_str()).collect();
        if matches!(name, "node" | "nodejs") && texts.first() == Some(&"--test") {
            let known = texts[1..].iter().all(|one| {
                !one.starts_with('-')
                    || ((one.starts_with("--test-name-pattern")
                        || one.starts_with("--test-reporter=spec")
                        || one.starts_with("--test-reporter=tap")
                        || one.starts_with("--test-reporter=dot")
                        || one.starts_with("--test-concurrency")
                        || one.starts_with("--test-timeout")
                        || one.starts_with("--test-skip-pattern"))
                        || matches!(
                            *one,
                            "--test-only" | "--no-warnings" | "--enable-source-maps"
                        ))
            });
            for word in &args[1..] {
                self.option_path(word, shell);
            }
            if !known {
                self.ask(CODE);
            }
            return;
        }
        if name.starts_with("py")
            && texts.first() == Some(&"-m")
            && matches!(texts.get(1), Some(&"pytest" | &"unittest"))
        {
            for word in &args[2..] {
                self.option_path(word, shell);
            }
            if texts
                .iter()
                .any(|one| matches!(*one, "-p" | "-c" | "--rootdir"))
            {
                self.ask(CODE);
            }
            return;
        }
        // One file of the project, which the agent may have written itself.
        let file = args.first().filter(|one| !is_option(one));
        let ours = file.is_some_and(|file| {
            self.places(file, shell)
                .iter()
                .all(|place| matches!(place, Place::Inside(_)))
        });
        if ours
            && matches!(
                name,
                "node" | "nodejs" | "python" | "python3" | "py" | "ruby" | "php"
            )
        {
            self.ask_inside("Runs a program that the agent may have written.");
        } else {
            self.ask(CODE);
        }
    }

    fn packages(&mut self, name: &str, args: &[Word]) {
        let mut at = 0;
        while args.get(at).is_some_and(|one| {
            matches!(
                one.text.as_str(),
                "--silent" | "-s" | "--no-color" | "--loglevel=error"
            )
        }) {
            at += 1;
        }
        let Some(what) = args.get(at) else {
            return self.ask(INSTALLS);
        };
        let rest = &args[at + 1..];
        match what.text.to_lowercase().as_str() {
            "publish" | "unpublish" | "deprecate" | "owner" | "access" | "dist-tag" | "team"
            | "star" | "hook" => {
                self.never("Agents publish nothing and change nothing on other computers.");
            }
            "token" | "login" | "adduser" | "logout" | "whoami" | "profile" => {
                self.never("Agents do not ask this computer for keys.");
            }
            "test" | "t" | "tst" if name == "bun" => self.option_paths(rest),
            "test" | "t" | "tst" => self.script("test", rest),
            "start" | "stop" | "restart" => self.script(&what.text, rest),
            "run" | "run-script" | "rum" | "urn" => match rest.split_first() {
                Some((script, rest)) if !is_option(script) && !script.open => {
                    self.script(&script.text, rest)
                }
                None => {}
                _ => self.ask(CODE),
            },
            "exec" | "x" | "dlx" | "create" | "init" => {
                self.ask(FETCHES);
                self.inner(rest, &["-p", "--package", "-c", "--call"], Shell::Sh);
                for word in rest {
                    self.smell(&word.text);
                }
            }
            "ls" | "list" | "-v" | "--version" | "help" | "why" | "explain" | "root" | "prefix" => {
            }
            "install" | "i" | "ci" | "add" | "update" | "up" | "upgrade" | "audit" | "dedupe"
            | "link" | "rebuild" | "remove" | "uninstall" | "view" | "outdated" => {
                self.ask(INSTALLS);
            }
            "config" | "set" | "get" | "c" => {
                self.ask("Looks at or changes settings that may hold keys.")
            }
            // `yarn lint` is `yarn run lint`.
            other
                if name != "npm"
                    && self
                        .here
                        .scripts()
                        .is_some_and(|all| all.contains_key(other)) =>
            {
                self.script(&what.text, rest);
            }
            _ => self.ask(STRANGE),
        }
    }

    fn option_paths(&mut self, args: &[Word]) {
        for word in args {
            self.option_path(word, Shell::Sh);
        }
    }

    /// What a script of `package.json` really runs, with the ones that run before and after it.
    fn script(&mut self, name: &str, args: &[Word]) {
        // These are for the program that starts it, such as `--script-shell`.
        if args
            .iter()
            .take_while(|one| one.text != "--")
            .any(is_option)
        {
            self.ask(CODE);
        }
        // Another folder may have scripts of its own.
        if self.wheres.len() > 1 {
            return self.ask(CODE);
        }
        let Some(scripts) = self.here.scripts() else {
            return self.ask(CODE);
        };
        let Some(line) = scripts.get(name) else {
            return self.ask("There is no script of that name.");
        };
        let args = args.strip_prefix(&[Word::plain("--")][..]).unwrap_or(args);
        let mut lines: Vec<String> = [format!("pre{name}"), format!("post{name}")]
            .iter()
            .filter_map(|name| scripts.get(name).cloned())
            .collect();
        lines.push(if args.is_empty() {
            line.clone()
        } else {
            format!("{line} {}", quoted(args))
        });
        for line in lines {
            self.line(&line, Shell::Sh);
            // Windows gives scripts to another shell, which reads some letters in another way.
            if cfg!(windows) {
                self.line(&line.replace('\'', "\""), Shell::Cmd);
            }
        }
    }

    fn cargo(&mut self, args: &[Word]) {
        let args = match args.first() {
            Some(first) if first.text.starts_with('+') => {
                self.ask(INSTALLS);
                &args[1..]
            }
            _ => args,
        };
        if args.iter().take_while(|one| one.text != "--").any(|one| {
            one.text.starts_with("--config")
                || one.text.starts_with("--manifest-path")
                || one.text.starts_with("--target-dir")
                || one.text.starts_with("-Z")
                || one.text.starts_with("-C")
        }) {
            self.ask(CODE);
        }
        match args.first().map(|one| one.text.as_str()) {
            Some(
                "test" | "t" | "check" | "c" | "build" | "b" | "clippy" | "fmt" | "tree"
                | "metadata" | "doc" | "--version" | "-V",
            ) => {}
            Some("run" | "r" | "bench") => {
                self.ask_inside("Runs a program that the agent may have written.")
            }
            Some("publish" | "yank" | "owner") => {
                self.never("Agents publish nothing and change nothing on other computers.")
            }
            Some("login" | "logout") => self.never("Agents do not ask this computer for keys."),
            Some("install" | "add" | "update" | "fetch") => self.ask(INSTALLS),
            _ => self.ask(STRANGE),
        }
    }

    fn git(&mut self, args: &[Word], shell: Shell) {
        let mut at = 0;
        while let Some(word) = args.get(at).filter(|one| is_option(one)) {
            at += 1;
            match word.text.as_str() {
                "--no-pager"
                | "--version"
                | "--literal-pathspecs"
                | "--no-optional-locks"
                | "-P" => {}
                "-C" => {
                    if let Some(to) = args.get(at) {
                        self.option_path(to, shell);
                        self.ask("Points git at another folder.");
                    }
                    at += 1;
                }
                text => {
                    self.ask("Changes the settings of git for this command.");
                    // `-c alias.x='!rm -rf /'` is a command in a setting.
                    let long = matches!(
                        text,
                        "-c" | "--git-dir"
                            | "--work-tree"
                            | "--namespace"
                            | "--config-env"
                            | "--exec-path"
                            | "--super-prefix"
                    );
                    let value = if text == "-c" {
                        args.get(at).map(|one| one.text.as_str())
                    } else {
                        text.strip_prefix("-c")
                    };
                    if let Some((name, value)) = value.and_then(|one| one.split_once('=')) {
                        if name.to_lowercase().starts_with("alias.") {
                            self.alias(value);
                        } else {
                            self.smell(value);
                        }
                    }
                    if long {
                        at += 1;
                    }
                }
            }
        }
        let Some(what) = args.get(at) else { return };
        let rest = &args[at + 1..];
        if what.open {
            self.ask(LATER);
            // It may turn out to be nothing at all.
            return self.git(rest, shell);
        }
        let what = what.text.to_lowercase();
        let has = |names: &[&str]| {
            rest.iter().any(|one| {
                names.iter().any(|name| {
                    one.text == *name
                        || (name.starts_with("--") && one.text.starts_with(&format!("{name}=")))
                })
            })
        };
        // `-vf`: short ones can stand together.
        let short = |letter: char| {
            rest.iter().take_while(|one| one.text != "--").any(|one| {
                is_option(one) && !one.text.starts_with("--") && one.text.contains(letter)
            })
        };
        // Git takes any beginning of a long name that is clear.
        let forced = rest
            .iter()
            .any(|one| one.text.starts_with("--forc") || one.text == "--mirror");
        const HISTORY: &str =
            "Agents do not rewrite history or change branches that are shared with yours.";
        const SHARED: &str = "That is shared with your own folder, so agents leave it alone.";
        match what.as_str() {
            "push" | "send-pack" | "http-push" => return self.never("Agents do not push."),
            "credential" | "credential-store" | "credential-cache" | "credential-manager" => {
                return self.never("Agents do not ask this computer for keys.");
            }
            _ if forced => return self.never("Agents force nothing."),
            "filter-branch" | "filter-repo" | "rebase" | "update-ref" | "symbolic-ref"
            | "replace" | "fast-import" | "gc" | "prune" | "repack" | "pack-refs"
            | "maintenance" => {
                return self.never(HISTORY);
            }
            "reflog"
                if rest.first().is_some_and(|one| {
                    matches!(one.text.as_str(), "expire" | "delete" | "drop")
                }) =>
            {
                return self.never(HISTORY);
            }
            // What is ignored would be shown by the next `git diff --cached`.
            "add" if short('f') => return self.never("Agents force nothing."),
            "commit"
                if rest.iter().any(|one| {
                    one.text.starts_with("--am")
                        || one.text.starts_with("--fixup")
                        || one.text.starts_with("--squash")
                }) =>
            {
                return self.never(HISTORY);
            }
            "reset"
                if rest.iter().any(|one| {
                    ["--h", "--k", "--me"]
                        .iter()
                        .any(|start| one.text.starts_with(start))
                }) =>
            {
                return self.never(HISTORY);
            }
            "checkout" | "switch"
                if short('f') || short('B') || short('C') || has(&["--discard-changes"]) =>
            {
                return self.never("Agents force nothing.");
            }
            "branch" | "tag" => {
                let looks = rest.iter().all(|one| {
                    matches!(
                        one.text.as_str(),
                        "-a" | "-r"
                            | "-v"
                            | "-vv"
                            | "-l"
                            | "--list"
                            | "--show-current"
                            | "--all"
                            | "-n"
                    )
                });
                if !looks {
                    self.never(SHARED);
                }
                return;
            }
            "stash" => {
                if !rest
                    .first()
                    .is_some_and(|one| matches!(one.text.as_str(), "list" | "show"))
                {
                    self.never(SHARED);
                }
                return;
            }
            "worktree" => {
                if rest.first().is_none_or(|one| one.text != "list") {
                    self.never(SHARED);
                }
                return;
            }
            "config" => {
                let reads = rest.iter().any(|one| {
                    matches!(
                        one.text.as_str(),
                        "--get" | "get" | "list" | "--list" | "-l" | "--get-all"
                    )
                });
                if reads {
                    self.ask("Settings of git may hold keys.");
                } else {
                    self.never(SHARED);
                }
                return;
            }
            "remote" => {
                match rest.first().map(|one| one.text.as_str()) {
                    None | Some("-v") => {}
                    Some("show" | "get-url") => self.ask(NET),
                    _ => self.never(SHARED),
                }
                return;
            }
            _ => {}
        }
        // Options that write a file, start a program or look elsewhere, for all that only look.
        let odd = rest.iter().any(|one| {
            [
                "--ou",
                "--ext",
                "--textc",
                "--open",
                "--no-ind",
                "--upload",
                "--exec",
                "--rec",
                "--rem",
                "--contents",
                "--filters",
                "--paginate",
            ]
            .iter()
            .any(|start| one.text.starts_with(start))
                || (what == "grep" && one.text.starts_with("-O"))
        });
        match what.as_str() {
            "status" | "diff" | "log" | "show" | "blame" | "annotate" | "ls-files" | "ls-tree"
            | "cat-file" | "rev-parse" | "rev-list" | "describe" | "shortlog" | "merge-base"
            | "name-rev" | "whatchanged" | "reflog" | "diff-tree" | "diff-index" | "diff-files"
            | "check-ignore" | "count-objects" | "version" | "help" | "for-each-ref"
            | "show-ref" => {
                if odd {
                    self.ask("This option can write files or start programs.");
                }
                // `HEAD:src/a.js` is not on the disk.
                for word in rest
                    .iter()
                    .filter(|one| !one.text.get(2..).is_some_and(|one| one.contains(':')))
                {
                    self.option_path(word, shell);
                }
            }
            "grep" => {
                if odd {
                    self.ask("This option can write files or start programs.");
                }
                // Without the names of the files, nobody can tell which lines come from one with keys.
                if short('h') || has(&["--heading", "--no-filename"]) {
                    self.ask("Shows lines without saying where they come from.");
                }
                self.keys_below("");
            }
            "add" => {}
            "rm" => {
                for word in rest.iter().filter(|one| !is_option(one)) {
                    self.touch(word, How::Delete, shell);
                }
            }
            "mv" => {
                for word in rest.iter().filter(|one| !is_option(one)) {
                    self.touch(word, How::Write, shell);
                }
                self.ask_inside(CHANGES);
            }
            "restore" | "apply" | "clean" | "commit" | "reset" => self.ask_inside(CHANGES),
            "checkout" | "switch" | "merge" | "cherry-pick" | "revert" | "am" | "pull"
            | "bisect" | "init" => {
                self.ask("Changes where git is, or runs what is set up there.");
                for word in rest {
                    self.smell(&word.text);
                }
            }
            "fetch" | "clone" | "ls-remote" | "submodule" | "lfs" => self.ask(NET),
            _ => match self.here.aliases.get(&what).cloned() {
                Some(alias) => {
                    self.ask("A short name for git that you set up yourself.");
                    self.alias(&alias);
                }
                None => self.ask("Git does not have this by itself."),
            },
        }
    }

    /// What stands behind a short name of git.
    fn alias(&mut self, value: &str) {
        self.depth += 1;
        if self.depth <= 8 {
            match value.strip_prefix('!') {
                Some(line) => self.line(line, Shell::Sh),
                None => {
                    if let Some(Simple { words, .. }) = cut(value, Shell::Sh).commands.first() {
                        self.git(words, Shell::Sh);
                    }
                }
            }
            self.smell(&format!("git {value}"));
        } else {
            self.ask("One command starts another one too many times.");
        }
        self.depth -= 1;
    }
}

#[cfg(test)]
mod tests;
