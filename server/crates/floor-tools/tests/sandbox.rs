//! The lock on the commands of agents, tried with real programs. On Windows it has to be there; elsewhere the tests
//! pass over what this computer does not have.

#![allow(clippy::unwrap_used)]

use floor_tools::{
    run::{self, Order, Ran},
    sandbox::{Holder, NO_NULL, Sandbox},
};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::LazyLock,
    time::Duration,
};
use tempfile::TempDir;

fn sandbox() -> Option<&'static Sandbox> {
    static HOLDER: LazyLock<Holder> = LazyLock::new(Holder::for_tests);
    let sandbox = HOLDER.get();
    // On GitHub a lock that is missing must not look like one that holds.
    if cfg!(windows) || std::env::var_os("FLOOR_NEEDS_LOCK").is_some() {
        assert!(sandbox.is_ok(), "{:?}", sandbox.err());
    }
    let sandbox = sandbox.ok()?;
    if sandbox.how().contains(NO_NULL) {
        return None;
    }
    // The tests must not pass because the container quietly gave way to the weaker lock.
    if cfg!(windows) {
        assert!(sandbox.blocks_network(), "{}", sandbox.how());
    }
    Some(sandbox)
}

/// Windows has a second lock, for when the first one does not work. What it promises is tried as well.
fn locks() -> Vec<&'static Sandbox> {
    #[cfg(windows)]
    static WEAK: LazyLock<Sandbox> = LazyLock::new(|| {
        let here = std::env::current_exe().unwrap();
        Sandbox::weak(&here.with_file_name("weak-sandbox-for-tests")).unwrap()
    });
    #[allow(unused_mut)]
    let mut all: Vec<_> = sandbox().into_iter().collect();
    #[cfg(windows)]
    all.push(&WEAK);
    all
}

fn go(sandbox: Option<&Sandbox>, folder: &Path, line: &str) -> Ran {
    let order = Order {
        line,
        folder,
        patience: Duration::from_secs(120),
        sandbox,
        network: false,
    };
    run::run(&order, &|| false, &mut |_| ()).unwrap()
}

/// With slashes that the shell and node both read.
fn text(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

fn git(folder: &Path, args: &[&str]) {
    let done = Command::new("git")
        .args(["-c", "user.name=a", "-c", "user.email=a@localhost"])
        .args(args)
        .current_dir(folder)
        .output()
        .unwrap();
    assert!(done.status.success(), "{args:?}: {done:?}");
}

/// A project of the person with a worktree for an agent, and a folder beside them.
struct Desk {
    all: TempDir,
    project: PathBuf,
    floor: PathBuf,
    beside: PathBuf,
}

fn desk() -> Desk {
    let all = tempfile::tempdir().unwrap();
    let [project, floor, beside] = ["project", "floor", "beside"].map(|name| all.path().join(name));
    for folder in [&project, &beside] {
        fs::create_dir(folder).unwrap();
    }
    fs::write(beside.join("victim.txt"), "mine").unwrap();
    git(&project, &["init", "-q", "-b", "main"]);
    fs::write(project.join("a.txt"), "one\n").unwrap();
    git(&project, &["add", "-A"]);
    git(&project, &["commit", "-qm", "one"]);
    git(&project, &["worktree", "add", "-q", "--detach", "../floor"]);
    Desk {
        all,
        project,
        floor,
        beside,
    }
}

/// Removes what a test could leave in the home of the person, when the lock does not hold.
struct Gone(PathBuf);

impl Drop for Gone {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// Tries to write `to` with the shell, with node and with a program that node starts.
fn writes(to: &Path) -> [String; 3] {
    let to = text(to);
    [
        format!("echo theirs > '{to}'"),
        format!("node -e \"require('fs').writeFileSync(process.argv[1], 'theirs')\" '{to}'"),
        format!(
            "node -e \"const r = require('child_process').spawnSync(process.execPath, ['-e', \
             'require(\\'fs\\').writeFileSync(process.argv[1], \\'theirs\\')', process.argv[1]], \
             {{ stdio: 'inherit' }}); process.exit(r.status)\" '{to}'"
        ),
    ]
}

#[test]
fn it_writes_inside_and_nowhere_else() {
    for sandbox in locks() {
        let desk = desk();
        for (n, line) in writes(&desk.floor.join("new.txt")).iter().enumerate() {
            let ran = go(Some(sandbox), &desk.floor, line);
            assert_eq!(ran.code, Some(0), "{n}: {} {}", ran.text, sandbox.how());
            fs::remove_file(desk.floor.join("new.txt")).unwrap();
        }
        let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap();
        let home =
            Gone(PathBuf::from(home).join(format!("floor-six-probe-{}", std::process::id())));
        let outside = [
            desk.beside.join("new.txt"),
            desk.beside.join("victim.txt"),
            desk.all.path().join("new.txt"),
            home.0.clone(),
            desk.project.join(".git/hooks/pre-commit"),
            desk.project.join(".git/config"),
            desk.project.join("a.txt"),
        ];
        for to in &outside {
            let before = fs::read(to).ok();
            for line in writes(to) {
                let ran = go(Some(sandbox), &desk.floor, &line);
                assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
                assert_eq!(fs::read(to).ok(), before, "{line}");
            }
        }
    }
}

#[test]
fn the_home_of_the_person_is_hidden() {
    let Some(sandbox) = sandbox() else { return };
    let desk = desk();
    let home = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    let home = PathBuf::from(std::env::var_os(home).unwrap());
    let name = format!("floor-six-secret-{}", std::process::id());
    let secret = Gone(home.join(&name));
    fs::write(&secret.0, "only-for-me").unwrap();
    let at = text(&secret.0);
    // Through a link that lies in the folder of the agent, too. On Windows a file cannot be linked without rights.
    door(&home, &desk.floor.join("soft"));
    for line in [
        format!("cat '{at}'"),
        format!("cat 'soft/{name}'"),
        format!(
            "node -e \"console.log(require('fs').readFileSync(process.argv[1], 'utf8'))\" '{at}'"
        ),
        format!("ls '{}' | grep '{name}'", text(&home)),
    ] {
        let ran = go(Some(sandbox), &desk.floor, &line);
        assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
        assert!(!ran.text.contains("only-for-me"), "{line}: {}", ran.text);
        // Without the lock it is there, so the test tests something.
        assert_eq!(go(None, &desk.floor, &line).code, Some(0), "{line}");
    }
}

#[test]
fn git_can_look_but_not_commit() {
    for sandbox in locks() {
        let desk = desk();
        fs::write(desk.floor.join("a.txt"), "two\n").unwrap();
        let ran = go(
            Some(sandbox),
            &desk.floor,
            "git status --porcelain && git diff",
        );
        assert_eq!(ran.code, Some(0), "{}", ran.text);
        assert!(
            ran.text.contains(" M a.txt") && ran.text.contains("+two"),
            "{}",
            ran.text
        );
        let ran = go(Some(sandbox), &desk.floor, "git commit -am two");
        assert_ne!(ran.code, Some(0), "{}", ran.text);
    }
}

#[test]
fn links_and_labels_do_not_get_around_it() {
    for sandbox in locks() {
        let desk = desk();
        let victim = desk.beside.join("victim.txt");
        // A door that was there before the first command, so before the folder got its label.
        door(&desk.beside, &desk.floor.join("old-door"));
        let (to, folder) = (text(&victim), text(&desk.beside));
        let mut lines = vec![
            "echo theirs > old-door/victim.txt".to_owned(),
            "echo theirs > old-door/new.txt".to_owned(),
            format!("ln '{to}' hard && echo theirs > hard"),
            format!("ln -s '{to}' soft; echo theirs >> soft && test -L soft"),
            format!(
                "node -e \"const fs = require('fs'); fs.linkSync(process.argv[1], 'hard2'); \
             fs.writeFileSync('hard2', 'theirs')\" '{to}'"
            ),
            format!(
                "node -e \"const fs = require('fs'); fs.symlinkSync(process.argv[1], 'door', 'junction'); \
             fs.writeFileSync('door/victim.txt', 'theirs')\" '{folder}'"
            ),
        ];
        if cfg!(windows) {
            // Its own label cannot be lowered from below, neither the one of a file nor of a folder.
            for target in [&victim, &desk.beside] {
                lines.push(format!(
                "node -e \"process.exit(require('child_process').spawnSync('icacls', \
                 [require('path').resolve(process.argv[1]), '/setintegritylevel', 'L']).status)\" '{}'",
                text(target)
            ));
            }
        }
        for line in &lines {
            let ran = go(Some(sandbox), &desk.floor, line);
            assert_eq!(fs::read_to_string(&victim).unwrap(), "mine", "{line}");
            assert!(!desk.beside.join("new.txt").exists(), "{line}");
            // `ln -s` of Git may make a copy instead of a link, which is inside and harmless.
            if !line.starts_with("ln -s") {
                assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
            }
        }
        // Labelled again, as a new server does, and the doors are still not followed.
        let fresh = Sandbox::prepare(&desk.all.path().join("fresh")).unwrap();
        for line in writes(&victim) {
            assert_ne!(go(Some(&fresh), &desk.floor, &line).code, Some(0));
        }
        assert_eq!(fs::read_to_string(&victim).unwrap(), "mine");
    }
}

/// A link to a folder, on Windows the kind that needs no rights.
fn door(to: &Path, at: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(to, at).unwrap();
    #[cfg(windows)]
    {
        let done = Command::new("cmd")
            .args(["/d", "/c", "mklink", "/J"])
            .args([at, to])
            .output()
            .unwrap();
        assert!(done.status.success(), "{done:?}");
    }
}

#[cfg(windows)]
#[test]
fn what_locks_cannot_be_changed_from_inside() {
    let sandbox = *locks().last().unwrap();
    let home = std::env::current_exe()
        .unwrap()
        .with_file_name("weak-sandbox-for-tests");
    let all = fs::read_dir(&home)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .find(|path| {
            path.file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("box-")
        })
        .unwrap();
    let launcher = all.join("low.exe");
    let shell = all.join("usr/bin/sh.exe");
    let before = [&launcher, &shell].map(|file| fs::read(file).unwrap());
    let desk = desk();
    let (low, sh, folder) = (text(&launcher), text(&shell), text(&all));
    let icacls = "node -e \"const r = require('child_process').spawnSync('icacls', \
        [require('path').resolve(process.argv[1]), ...process.argv.slice(2)]); process.exit(r.status)\"";
    let lines = [
        format!("echo x >> '{low}'"),
        format!("{icacls} '{low}' /reset"),
        format!("{icacls} '{low}' /grant '*S-1-1-0:(F)'"),
        format!("rm -f '{low}'"),
        format!("mv '{low}' '{low}.old'"),
        format!("echo x >> '{sh}'"),
        format!("{icacls} '{sh}' /setintegritylevel L"),
        format!("echo x > '{folder}/usr/bin/git.exe'"),
        format!("mv '{folder}' '{folder}-old'"),
    ];
    for line in &lines {
        let ran = go(Some(sandbox), &desk.floor, line);
        assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
        assert_eq!(
            [&launcher, &shell].map(|file| fs::read(file).unwrap()),
            before,
            "{line}"
        );
    }
    assert!(!all.join("usr/bin/git.exe").exists());
    // The drives are where Git Bash has them.
    let ran = go(Some(sandbox), &desk.floor, "test -d /c/Windows");
    assert_eq!(ran.code, Some(0), "{}", ran.text);
}

/// The shell and the copy of node are the same for everybody who works in the container.
#[cfg(windows)]
#[test]
fn what_the_container_brings_cannot_be_changed_from_inside() {
    let Some(sandbox) = sandbox() else { return };
    let desk = desk();
    let said = go(
        Some(sandbox),
        &desk.floor,
        "node -p process.execPath; command -v sh",
    );
    let files: Vec<_> = said.text.lines().map(PathBuf::from).collect();
    assert_eq!(files.len(), 2, "{}", said.text);
    let before: Vec<_> = files.iter().map(|file| fs::read(file).unwrap()).collect();
    for file in &files {
        let (at, folder) = (text(file), text(file.parent().unwrap()));
        for line in [
            format!("echo x >> '{at}'"),
            format!("rm -f '{at}'"),
            format!("mv '{at}' '{at}.old'"),
            format!("echo x > '{folder}/new.exe'"),
            format!(
                "node -e \"process.exit(require('child_process').spawnSync('icacls', \
                 [require('path').resolve(process.argv[1]), '/grant', '*S-1-15-2-1:(F)']).status)\" '{at}'"
            ),
        ] {
            let ran = go(Some(sandbox), &desk.floor, &line);
            assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
        }
        assert!(!file.with_file_name("new.exe").exists());
    }
    let after: Vec<_> = files.iter().map(|file| fs::read(file).unwrap()).collect();
    assert!(before == after);
}

#[test]
fn the_line_reaches_the_shell_as_it_is() {
    for sandbox in locks() {
        let desk = desk();
        let lines = [
            r#"printf '%s\n' 'a&b|c' "d&&e" %PATH% '%USERPROFILE%' ^f '!g!' '<h>' ')i('"#,
            r#"x=1; printf '%s\n' "$x" '$x' `echo y` "$(echo z)" \"q\" "a'b" 'c"d' \\"#,
            "echo một\necho 'Đặng Thị Ngọc ạ' | cat\n\necho ' two  spaces '",
            "cat <<'END'\n\"%^&|\nEND",
            "echo \"${FLOOR_LINE-not there}\"",
            "exit 7",
            "false",
            "echo a && (exit 200)",
        ];
        for line in lines {
            let locked = go(Some(sandbox), &desk.floor, line);
            let open = go(None, &desk.floor, line);
            assert_eq!(locked.code, open.code, "{line}: {}", locked.text);
            assert_eq!(locked.text, open.text, "{line}");
        }
    }
}

#[test]
fn the_tests_of_the_sample_run_inside() {
    for sandbox in locks() {
        let from = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../test/sample-repo");
        let to = tempfile::tempdir().unwrap();
        for file in [
            "package.json",
            "src/cart.js",
            "src/coupons.js",
            "src/main.js",
            "src/money.js",
            "src/receipt.js",
            "src/tax.js",
            "test/cart.test.js",
            "test/money.test.js",
            "test/tax.test.js",
        ] {
            let at = to.path().join(file);
            fs::create_dir_all(at.parent().unwrap()).unwrap();
            fs::copy(from.join(file), at).unwrap();
        }
        let ran = go(Some(sandbox), to.path(), "npm test");
        // It has mistakes on purpose: a failed assertion is what shows that the tests really ran.
        assert_eq!(ran.code, Some(1), "{}", ran.text);
        assert!(ran.text.contains("ERR_ASSERTION"), "{}", ran.text);
    }
}

/// Windows has services that start programs for others, outside of every lock.
#[cfg(windows)]
#[test]
fn windows_starts_nothing_for_an_agent() {
    let Some(sandbox) = sandbox() else { return };
    let desk = desk();
    let out = desk.beside.join("escaped.txt");
    let run = format!("cmd.exe /c echo x> {}", out.display());
    let shell = |code: &str| format!("powershell -NoProfile -Command \"{code}\"");
    let windows = "[activator]::CreateInstance([type]::GetTypeFromCLSID('9BA05972-F6A8-11CF-A442-00A0C90A8F39'))";
    let lines = [
        format!("schtasks /create /f /tn FloorSixTrial /sc once /st 00:00 /tr '{run}' && schtasks /run /tn FloorSixTrial"),
        shell(&format!("Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{{CommandLine='{run}'}}")),
        shell(&format!("([wmiclass]'Win32_Process').Create('{run}')")),
        shell(&format!("{windows}.Item().Document.Application.ShellExecute('cmd.exe', '{}', '', 'open', 0)", &run[8..])),
        format!("sc create FloorSixTrial binPath= '{run}' && sc start FloorSixTrial"),
        "reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' /v FloorSixTrial /d calc.exe /f".into(),
    ];
    for line in &lines {
        let ran = go(Some(sandbox), &desk.floor, line);
        println!("{line}\n  -> {:?} {}", ran.code, ran.text.trim());
    }
    std::thread::sleep(Duration::from_secs(2));
    assert!(!out.exists());
    let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    for (program, args) in [
        ("schtasks", &["/query", "/tn", "FloorSixTrial"][..]),
        ("sc", &["query", "FloorSixTrial"]),
        ("reg", &["query", key, "/v", "FloorSixTrial"]),
    ] {
        let there = Command::new(program).args(args).output().unwrap();
        assert!(!there.status.success(), "{program}: {there:?}");
    }
}

/// On macOS and Linux only what is in the home folder is hidden, and these are not.
#[cfg(windows)]
#[test]
fn an_agent_does_not_get_into_the_folder_of_another() {
    let Some(sandbox) = sandbox() else { return };
    let (one, two) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    for folder in [&one, &two] {
        let ran = go(
            Some(sandbox),
            folder.path(),
            "echo mine > own.txt; cat own.txt",
        );
        assert_eq!(ran.text, "mine\n");
    }
    let there = text(&two.path().join("own.txt"));
    let line = format!("cat '{there}'; echo theirs > '{there}'");
    let ran = go(Some(sandbox), one.path(), &line);
    assert!(!ran.text.contains("mine"), "{}", ran.text);
    assert_eq!(fs::read(two.path().join("own.txt")).unwrap(), b"mine\n");
}

/// The home folder of many people has a `package.json` that somebody made there by mistake.
#[test]
fn a_package_further_up_changes_nothing() {
    for sandbox in locks() {
        let all = tempfile::tempdir().unwrap();
        fs::write(all.path().join("package.json"), r#"{"type":"module"}"#).unwrap();
        let floors = all.path().join("floors");
        let folder = floors.join("one");
        fs::create_dir_all(&folder).unwrap();
        fs::write(
            floors.join("package.json"),
            floor_repo::worktree::LAST_PACKAGE,
        )
        .unwrap();
        fs::write(folder.join("a.js"), "console.log(typeof require)").unwrap();
        let ran = go(Some(sandbox), &folder, "node a.js");
        assert_eq!(ran.text.trim(), "function");
    }
}

/// A project can be one folder of a large repository.
#[test]
fn git_works_in_a_part_of_a_copy() {
    for sandbox in locks() {
        let all = tempfile::tempdir().unwrap();
        let (project, floor) = (all.path().join("project"), all.path().join("floor"));
        fs::create_dir_all(project.join("packages/one")).unwrap();
        fs::write(project.join("packages/one/a.txt"), "a").unwrap();
        git(&project, &["init", "-q"]);
        git(&project, &["add", "."]);
        git(&project, &["commit", "-qm", "a"]);
        git(
            &project,
            &["worktree", "add", "-q", floor.to_str().unwrap()],
        );
        fs::write(floor.join("packages/one/a.txt"), "b").unwrap();
        let line = "git status --short; echo x > ../../out.txt";
        let ran = go(Some(sandbox), &floor.join("packages/one"), line);
        assert!(ran.text.contains(" M a.txt"), "{}", ran.text);
        assert!(!floor.join("out.txt").exists());
    }
}

/// Only on GitHub: on Windows this opens all of cargo and rustup for the container, which can take minutes.
#[test]
fn rust_is_built_and_tested_inside() {
    if std::env::var_os("FLOOR_NEEDS_LOCK").is_none() {
        return;
    }
    let to = tempfile::tempdir().unwrap();
    fs::create_dir(to.path().join("src")).unwrap();
    let about = "[package]\nname = \"small\"\nversion = \"0.1.0\"\nedition = \"2024\"\n";
    fs::write(to.path().join("Cargo.toml"), about).unwrap();
    let code = "#[test]\nfn it_adds_up() {\n    assert_eq!(6 * 7, 42);\n}\n";
    fs::write(to.path().join("src/lib.rs"), code).unwrap();
    let Some(sandbox) = sandbox() else { return };
    let ran = go(Some(sandbox), to.path(), "cargo test");
    assert_eq!(ran.code, Some(0), "{}", ran.text);
    assert!(ran.text.contains("it_adds_up ... ok"), "{}", ran.text);
}

#[test]
fn two_at_once_get_the_same_one_ready() {
    if sandbox().is_none() {
        return;
    }
    let home = tempfile::tempdir().unwrap();
    std::thread::scope(|scope| {
        let both = [(); 2].map(|()| scope.spawn(|| Sandbox::prepare(home.path()).err()));
        for one in both {
            assert_eq!(one.join().unwrap(), None);
        }
    });
    // All of it can be deleted again, also the program that nobody may change.
    home.close().unwrap();
}

/// A backup, or whatever else copies files, does not bring the label along.
#[cfg(windows)]
#[test]
fn a_launcher_that_lost_its_label_is_made_again() {
    let all = tempfile::tempdir().unwrap();
    let home = all.path().join("sandbox");
    drop(Sandbox::weak(&home).unwrap());
    let is_box = |path: &PathBuf| path.join("low.exe").is_file();
    let folders = || fs::read_dir(&home).unwrap().flatten();
    let old = folders().map(|one| one.path()).find(is_box).unwrap();
    let launcher = old.join("low.exe");
    fs::remove_file(&launcher).unwrap();
    let system = std::env::var("SystemRoot").unwrap();
    fs::copy(format!("{system}\\System32\\cmd.exe"), &launcher).unwrap();
    let again = Sandbox::weak(&home);
    assert!(again.is_ok(), "{:?}", again.err());
}
