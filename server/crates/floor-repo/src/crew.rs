//! The hooks that git runs for the person, and everything they start, so that nothing stays behind when the server ends.
//! The hooks go first and git after them: a git that is killed leaves its lock in the repository, and nobody could commit
//! any more. One whose hook is gone tidies up by itself.

use std::{
    path::{Path, PathBuf},
    process::Child,
    sync::{Arc, Mutex, PoisonError},
    thread,
    time::{Duration, Instant},
};

/// How long git may take to tidy up.
const TIDY: Duration = Duration::from_secs(3);
const LOOK: Duration = Duration::from_millis(50);

struct Crew {
    dir: PathBuf,
    all: here::All,
}

static AT_WORK: Mutex<Vec<Arc<Crew>>> = Mutex::new(Vec::new());

fn at_work(is_wanted: &dyn Fn(&Path) -> bool) -> Vec<Arc<Crew>> {
    let all = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    all.iter()
        .filter(|one| is_wanted(&one.dir))
        .cloned()
        .collect()
}

/// On the list until it is dropped.
pub struct Member(Arc<Crew>);

impl Member {
    pub fn new(dir: &Path, git: &Child) -> Self {
        let crew = Arc::new(Crew {
            dir: dir.into(),
            all: here::All::of(git),
        });
        let mut all = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
        all.push(crew.clone());
        Self(crew)
    }

    pub fn end(&self) {
        self.0.all.end();
    }

    /// Git was ended in the middle of its work, whatever it says about how it ended.
    pub fn was_cut(&self) -> bool {
        self.0.all.was_cut()
    }
}

impl Drop for Member {
    fn drop(&mut self) {
        let mut all = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
        all.retain(|one| !Arc::ptr_eq(one, &self.0));
    }
}

/// Lets every git below the wanted folders finish until then, and ends what is still there.
pub fn end(until: Instant, is_wanted: &dyn Fn(&Path) -> bool) {
    while !at_work(is_wanted).is_empty() && Instant::now() < until {
        thread::sleep(LOOK);
    }
    for one in at_work(is_wanted) {
        one.all.end();
    }
}

/// What `end` does when the tools of Windows hang.
#[cfg(all(test, windows))]
pub fn cut(is_wanted: &dyn Fn(&Path) -> bool) {
    for one in at_work(is_wanted) {
        one.all.end_at_once();
    }
}

#[cfg(windows)]
mod here {
    use super::{LOOK, TIDY};
    use std::{
        collections::HashMap,
        io::Read,
        os::windows::{io::AsRawHandle, process::CommandExt},
        process::{Child, Command, Stdio},
        sync::{
            Mutex, PoisonError,
            atomic::{AtomicBool, Ordering},
            mpsc,
        },
        thread,
        time::Instant,
    };
    use win32job::{ExtendedLimitInfo, Job};

    /// Only a list of what belongs to it. It does not end anything by itself: when the server is killed, git gets to the
    /// end of its commit alone.
    pub struct All {
        job: Mutex<Option<Job>>,
        cut: AtomicBool,
    }

    /// If it went well, and what it prints. Nothing when it takes long: these two ask a service of Windows that may hang for minutes.
    fn tool(name: &str, args: &[&str]) -> Option<(bool, Vec<u8>)> {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let mut child = Command::new(name)
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .ok()?;
        let mut out = child.stdout.take()?;
        let (tell, heard) = mpsc::channel();
        thread::spawn(move || {
            let mut all = Vec::new();
            let _ = out.read_to_end(&mut all);
            let _ = tell.send(all);
        });
        let all = heard.recv_timeout(TIDY).ok();
        if all.is_none() {
            let _ = child.kill();
        }
        let status = child.wait().ok()?;
        Some((status.success(), all?))
    }

    fn kill(pid: usize) -> Option<bool> {
        tool("taskkill", &["/F", "/PID", &pid.to_string()]).map(|(went_well, _)| went_well)
    }

    /// The names of all programs by their number.
    fn names() -> Option<HashMap<usize, String>> {
        let (_, out) = tool("tasklist", &["/NH", "/FO", "CSV"])?;
        let all: HashMap<usize, String> = String::from_utf8_lossy(&out)
            .lines()
            .filter_map(|line| {
                let mut words = line.split('"');
                let (name, pid) = (words.nth(1)?, words.nth(1)?);
                Some((pid.parse().ok()?, name.to_lowercase()))
            })
            .collect();
        (!all.is_empty()).then_some(all)
    }

    impl All {
        pub fn of(git: &Child) -> Self {
            let hold = || {
                let job = Job::create().ok()?;
                job.assign_process(git.as_raw_handle() as isize).ok()?;
                Some(job)
            };
            Self {
                job: Mutex::new(hold()),
                cut: AtomicBool::new(false),
            }
        }

        fn list(&self) -> Vec<usize> {
            let job = self.job.lock().unwrap_or_else(PoisonError::into_inner);
            let list = job.as_ref().map(Job::query_process_id_list);
            list.and_then(Result::ok).unwrap_or_default()
        }

        pub fn was_cut(&self) -> bool {
            self.cut.load(Ordering::SeqCst)
        }

        pub fn end(&self) {
            // Either way nothing of it is left afterwards.
            if self.hooks_first().is_none() {
                self.end_at_once();
            }
        }

        /// Nothing when that did not work.
        fn hooks_first(&self) -> Option<()> {
            let begun = Instant::now();
            loop {
                let there = self.list();
                if there.is_empty() {
                    return Some(());
                }
                if begun.elapsed() > TIDY {
                    return None;
                }
                let names = names()?;
                for pid in there {
                    let name = names.get(&pid).map(String::as_str);
                    if matches!(name, Some("git.exe" | "conhost.exe")) {
                        continue;
                    }
                    // The oldest comes first. While it lives nothing below it may go: a hook whose check is gone can
                    // take that for a good end, and git would commit.
                    if !kill(pid)? && self.list().contains(&pid) {
                        break;
                    }
                }
                thread::sleep(LOOK);
            }
        }

        /// Git as well, which may leave its lock behind. Windows does it as soon as nobody holds the list any more, and
        /// then says of each of them that it ended well.
        pub(super) fn end_at_once(&self) {
            let mut job = self.job.lock().unwrap_or_else(PoisonError::into_inner);
            if let Some(job) = job.take() {
                self.cut.store(true, Ordering::SeqCst);
                let mut limits = ExtendedLimitInfo::new();
                limits.limit_kill_on_job_close();
                let _ = job.set_extended_limit_info(&limits);
            }
        }
    }
}

#[cfg(unix)]
mod here {
    use super::{LOOK, TIDY};
    use rustix::process::{Pid, Signal, kill_process_group, test_kill_process_group};
    use std::{process::Child, thread, time::Instant};

    /// Git was started as a group of its own.
    pub struct All(Option<Pid>);

    impl All {
        pub fn of(git: &Child) -> Self {
            Self(git.id().try_into().ok().and_then(Pid::from_raw))
        }

        /// Whoever is ended by a signal says so.
        pub fn was_cut(&self) -> bool {
            false
        }

        /// Git takes its locks away when it is asked to end.
        pub fn end(&self) {
            let Some(group) = self.0 else { return };
            let _ = kill_process_group(group, Signal::TERM);
            let begun = Instant::now();
            while test_kill_process_group(group).is_ok() {
                if begun.elapsed() > TIDY {
                    let _ = kill_process_group(group, Signal::KILL);
                    return;
                }
                thread::sleep(LOOK);
            }
        }
    }
}
