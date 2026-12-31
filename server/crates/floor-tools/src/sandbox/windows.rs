//! Windows has two locks. The strong one is a container, see [`container`]. Where that does not work, the commands run at
//! low integrity, see [`low`]: they cannot write outside their folder either, but read files and reach the network.

#[path = "container.rs"]
pub(crate) mod container;
#[path = "low.rs"]
mod low;
#[path = "msvc.rs"]
mod msvc;

use super::{Settings, Way};
use std::{io, path::Path};

pub(super) enum System {
    Container(container::System),
    Low(low::System),
}

impl System {
    pub(super) fn strong(home: &Path) -> Result<Self, String> {
        container::System::prepare(home).map(Self::Container)
    }

    /// The strong one works. What the other one needs is large, and made again should it ever be needed.
    pub(super) fn settle(home: &Path) {
        low::tidy(home, "box-", Path::new(""));
    }

    /// Before the weaker lock takes the place of the strong one.
    pub(super) fn give_way() {
        container::close_tools();
    }

    /// What Windows itself knows about it.
    pub(super) fn take_away() -> io::Result<()> {
        container::take_away()
    }

    pub(super) fn weak(home: &Path) -> Result<Self, String> {
        low::System::prepare(home).map(Self::Low)
    }

    pub(super) fn how(&self) -> &'static str {
        match self {
            Self::Container(_) => container::HOW,
            Self::Low(_) => low::HOW,
        }
    }

    pub(super) fn blocks_network(&self) -> bool {
        matches!(self, Self::Container(_))
    }

    /// Puts away what was made for it, so that it is made again. Not while somebody uses it.
    pub(super) fn forget(&self, home: &Path) -> bool {
        match self {
            Self::Container(system) => system.forget(home),
            Self::Low(system) => system.forget(home),
        }
    }

    pub(super) fn command(
        &self,
        line: &str,
        folder: &Path,
        temporary: &Path,
        network: bool,
    ) -> io::Result<(Way, Settings)> {
        match self {
            Self::Container(system) => system.command(line, folder, temporary, network),
            Self::Low(system) => system
                .command(line, folder, temporary)
                .map(|(command, settings)| (Way::Program(command), settings)),
        }
    }
}

/// The name of a folder for something new, which gets its real name when it is whole. The clock stands still for a
/// moment on some computers, so two at once need a number as well.
fn fresh(home: &Path) -> std::path::PathBuf {
    use std::{
        sync::atomic::{AtomicU32, Ordering},
        time::{SystemTime, UNIX_EPOCH},
    };
    static MADE: AtomicU32 = AtomicU32::new(0);
    let now = SystemTime::now().duration_since(UNIX_EPOCH);
    home.join(format!(
        "new-{}-{}-{}",
        std::process::id(),
        now.map_or(0, |time| time.as_nanos()),
        MADE.fetch_add(1, Ordering::Relaxed)
    ))
}

/// Makes `all` when it is not there: built beside and then renamed, so it is there as a whole or not at all, also when
/// two do this at once.
fn build_once(
    home: &Path,
    all: &Path,
    build: impl FnOnce(&Path) -> io::Result<()>,
) -> io::Result<bool> {
    if all.is_dir() {
        return Ok(false);
    }
    let new = fresh(home);
    if let Err(error) = build(&new).and_then(|()| std::fs::rename(&new, all)) {
        let _ = std::fs::remove_dir_all(&new);
        if !all.is_dir() {
            return Err(error);
        }
    }
    Ok(true)
}

fn put_away(home: &Path, folder: &Path) -> bool {
    let gone = home.join(format!("gone-{}", fresh(Path::new("")).display()));
    let put_away = std::fs::rename(folder, &gone).is_ok();
    if put_away {
        let _ = std::fs::remove_dir_all(gone);
    }
    put_away
}
