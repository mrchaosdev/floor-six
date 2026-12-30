//! Linux: `bwrap` shows everything read-only, apart from the folder and the temporary folder. The home folder is empty
//! but for the tools in it, and other programs of the person cannot be seen.

use super::{Settings, home};
use crate::shells;
use std::{
    io,
    path::{Path, PathBuf},
    process::Command,
};

pub(super) const HOW: &str = "Linux shows agents everything read-only, apart from their own folder and their own temporary folder (bwrap). It also cuts the network, apart from this computer inside the command, until you say yes to a command that needs it. Your home folder is hidden, apart from the tools in it. Other files can be read.";
pub(super) const BLOCKS_NETWORK: bool = true;

pub(super) struct System {
    bwrap: PathBuf,
}

impl System {
    pub(super) fn prepare(_home: &Path) -> Result<Self, String> {
        let bwrap = shells::on_path("bwrap")
            .ok_or("bwrap (bubblewrap) is not installed. It keeps agents in their folder.")?;
        Ok(Self { bwrap })
    }

    pub(super) fn command(
        &self,
        line: &str,
        folder: &Path,
        temporary: &Path,
        network: bool,
    ) -> io::Result<(Command, Settings)> {
        let mut command = Command::new(&self.bwrap);
        if !network {
            // A network of its own with nothing but loopback.
            command.arg("--unshare-net");
        }
        command.args(["--unshare-pid", "--ro-bind", "/", "/"]);
        command.args(["--dev", "/dev", "--proc", "/proc"]);
        let mut hidden = Vec::new();
        // The sockets of the desktop: whoever reaches them can have other programs do things, or ask for passwords.
        let desktop = Path::new("/run/user");
        if desktop.is_dir() {
            command.arg("--tmpfs").arg(desktop);
            hidden.push(desktop.to_path_buf());
        }
        if let Some(home) = home::look(folder) {
            command.arg("--tmpfs").arg(&home.hidden);
            for open in &home.open {
                command.arg("--ro-bind").args([open, open]);
            }
            hidden.push(home.hidden);
        }
        command
            .arg("--bind")
            .args([folder, folder])
            .arg("--bind")
            .args([temporary, temporary]);
        // Last, because the places for the folders above had to be made in there first.
        for place in &hidden {
            command.arg("--remount-ro").arg(place);
        }
        command
            .arg("--chdir")
            .arg(folder)
            .args(["--die-with-parent", "/bin/sh", "-c", line]);
        Ok((command, Vec::new()))
    }
}
