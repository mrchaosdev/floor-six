//! Linux: `bwrap` shows everything read-only, apart from the folder and the temporary folder.

use super::Settings;
use crate::shells;
use std::{
    io,
    path::{Path, PathBuf},
    process::Command,
};

pub(super) const HOW: &str = "Linux shows agents everything read-only, apart from their own folder and their own temporary folder (bwrap). It also cuts the network, apart from this computer inside the command, until you say yes to a command that needs it. Reading files is not blocked.";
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
        command
            .args(["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc"])
            .arg("--bind")
            .args([folder, folder])
            .arg("--bind")
            .args([temporary, temporary])
            .args(["--die-with-parent", "/bin/sh", "-c", line]);
        Ok((command, Vec::new()))
    }
}
