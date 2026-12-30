//! The lock on the commands of agents, tried with real programs. On Windows it has to be there; elsewhere the tests
//! pass over what this computer does not have.

#![allow(clippy::unwrap_used)]

use floor_tools::{
    run::{self, Order, Ran},
    sandbox::{Holder, Sandbox},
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
    sandbox.ok()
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
    let Some(sandbox) = sandbox() else { return };
    let desk = desk();
    for (n, line) in writes(&desk.floor.join("new.txt")).iter().enumerate() {
        let ran = go(Some(sandbox), &desk.floor, line);
        assert_eq!(ran.code, Some(0), "{n}: {}", ran.text);
        fs::remove_file(desk.floor.join("new.txt")).unwrap();
    }
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap();
    let home = Gone(PathBuf::from(home).join(format!("floor-six-probe-{}", std::process::id())));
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

/// Windows cannot do this yet.
#[cfg(unix)]
#[test]
fn the_home_of_the_person_is_hidden() {
    let Some(sandbox) = sandbox() else { return };
    let desk = desk();
    let home = PathBuf::from(std::env::var_os("HOME").unwrap());
    let name = format!("floor-six-secret-{}", std::process::id());
    let secret = Gone(home.join(&name));
    fs::write(&secret.0, "only-for-me").unwrap();
    let at = text(&secret.0);
    // Through a link that lies in the folder of the agent, too.
    std::os::unix::fs::symlink(&secret.0, desk.floor.join("soft")).unwrap();
    for line in [
        format!("cat '{at}'"),
        "cat soft".into(),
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
    let Some(sandbox) = sandbox() else { return };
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

#[test]
fn links_and_labels_do_not_get_around_it() {
    let Some(sandbox) = sandbox() else { return };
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
    let Some(sandbox) = sandbox() else { return };
    let home = std::env::current_exe()
        .unwrap()
        .with_file_name("sandbox-for-tests");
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

#[test]
fn the_line_reaches_the_shell_as_it_is() {
    let Some(sandbox) = sandbox() else { return };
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

#[test]
fn the_tests_of_the_sample_run_inside() {
    let Some(sandbox) = sandbox() else { return };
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
    drop(Sandbox::prepare(&home).unwrap());
    let is_box = |path: &PathBuf| path.join("low.exe").is_file();
    let folders = || fs::read_dir(&home).unwrap().flatten();
    let old = folders().map(|one| one.path()).find(is_box).unwrap();
    let launcher = old.join("low.exe");
    fs::remove_file(&launcher).unwrap();
    let system = std::env::var("SystemRoot").unwrap();
    fs::copy(format!("{system}\\System32\\cmd.exe"), &launcher).unwrap();
    let again = Sandbox::prepare(&home);
    assert!(again.is_ok(), "{:?}", again.err());
}
