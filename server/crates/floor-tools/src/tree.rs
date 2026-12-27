//! Everything that a program started, so that nothing stays behind when it ends.

#[cfg(windows)]
mod here {
    use std::os::windows::io::{AsRawHandle, RawHandle};
    use win32job::{ExtendedLimitInfo, Job};

    /// Windows ends whatever is in the job when this is dropped, also when the server itself is killed.
    pub struct Tree {
        _job: Option<Job>,
    }

    impl Tree {
        fn hold(handle: Option<RawHandle>) -> Self {
            let hold = || {
                let mut limits = ExtendedLimitInfo::new();
                limits.limit_kill_on_job_close();
                let job = Job::create_with_limit_info(&limits).ok()?;
                job.assign_process(handle? as isize).ok()?;
                Some(job)
            };
            Self { _job: hold() }
        }

        /// What runs in a terminal.
        pub fn of(child: &dyn portable_pty::Child, _tty: Option<String>) -> Self {
            Self::hold(child.as_raw_handle())
        }

        /// What an agent runs.
        pub fn of_program(child: &std::process::Child) -> Self {
            Self::hold(Some(child.as_raw_handle()))
        }

        pub fn end(self) {}
    }

    pub fn hang_up(_shell: Option<u32>, _tty: Option<&str>) {}
}

#[cfg(unix)]
mod here {
    use rustix::process::{Pid, Signal, kill_process, kill_process_group};
    use std::{collections::HashSet, process::Command, thread, time::Duration};

    pub struct Tree {
        tty: Option<String>,
        /// The first program of a group of its own.
        group: Option<u32>,
    }

    impl Tree {
        /// What runs in a terminal.
        pub fn of(_child: &dyn portable_pty::Child, tty: Option<String>) -> Self {
            Self { tty, group: None }
        }

        /// What an agent runs. It has to be started as a group of its own.
        pub fn of_program(child: &std::process::Child) -> Self {
            Self {
                tty: None,
                group: Some(child.id()),
            }
        }

        /// The shell of a terminal is gone by now, and its number may belong to somebody else. What still sits at the
        /// terminal is ours. The program of an agent was not waited for yet, so its number is still its own.
        pub fn end(self) {
            let Some(group) = self.group else {
                return hang_up(None, self.tty.as_deref());
            };
            // Also the ones that left the group, as long as their parents are there to tell.
            let all = members(Some(group), None);
            if let Some(group) = group.try_into().ok().and_then(Pid::from_raw) {
                let _ = kill_process_group(group, Signal::KILL);
            }
            for pid in all {
                if let Some(pid) = Pid::from_raw(pid) {
                    let _ = kill_process(pid, Signal::KILL);
                }
            }
        }
    }

    /// Everything below `shell`, and everything at the terminal `tty` even when its parent is gone.
    fn members(shell: Option<u32>, tty: Option<&str>) -> Vec<i32> {
        let Ok(out) = Command::new("ps")
            .args(["-A", "-o", "pid=,ppid=,tty="])
            .output()
        else {
            return shell
                .and_then(|pid| pid.try_into().ok())
                .into_iter()
                .collect();
        };
        let out = String::from_utf8_lossy(&out.stdout);
        let all: Vec<(i32, i32, &str)> = out
            .lines()
            .filter_map(|line| {
                let mut words = line.split_whitespace();
                Some((
                    words.next()?.parse().ok()?,
                    words.next()?.parse().ok()?,
                    words.next().unwrap_or_default(),
                ))
            })
            .collect();
        let mut found: HashSet<i32> = shell
            .and_then(|pid| pid.try_into().ok())
            .into_iter()
            .collect();
        found.extend(
            all.iter()
                .filter(|(_, _, at)| Some(*at) == tty)
                .map(|(pid, _, _)| *pid),
        );
        loop {
            let before = found.len();
            for (pid, parent, _) in &all {
                if found.contains(parent) {
                    found.insert(*pid);
                }
            }
            if found.len() == before {
                break;
            }
        }
        // Never everybody, never the first process, never the server.
        let me = std::process::id() as i32;
        found
            .into_iter()
            .filter(|pid| *pid > 1 && *pid != me)
            .collect()
    }

    /// Asks everything to go, and makes it go when it does not.
    pub fn hang_up(shell: Option<u32>, tty: Option<&str>) {
        let all = members(shell, tty);
        for signal in [Signal::HUP, Signal::KILL] {
            for pid in &all {
                if let Some(pid) = Pid::from_raw(*pid) {
                    let _ = kill_process(pid, signal);
                }
            }
            if all.is_empty() {
                return;
            }
            thread::sleep(Duration::from_millis(100));
        }
    }
}

pub use here::{Tree, hang_up};
