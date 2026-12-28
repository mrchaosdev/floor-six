//! macOS: `sandbox-exec` with a profile that refuses every write outside the folder and the temporary folder.

use super::Settings;
use std::{ffi::OsString, io, path::Path, process::Command};

pub(super) const HOW: &str = "macOS refuses writes of agents outside their own folder and their own temporary folder (sandbox-exec). It also blocks the network, apart from this computer itself, until you say yes to a command that needs it. Reading files is not blocked.";
pub(super) const BLOCKS_NETWORK: bool = true;

const PROGRAM: &str = "/usr/bin/sandbox-exec";
const PROFILE: &str = r#"(version 1)
(allow default)
(deny file-write*)
(allow file-write*
  (subpath (param "FOLDER"))
  (subpath (param "TEMPORARY"))
  (literal "/dev/null")
  (literal "/dev/zero")
  (literal "/dev/tty")
  (literal "/dev/stdout")
  (literal "/dev/stderr")
  (subpath "/dev/fd"))"#;
/// Added for a closed command: only this computer itself, and sockets in files.
const OFFLINE: &str = r#"
(deny network*)
(allow network-bind (local ip "localhost:*"))
(allow network-inbound (local ip "localhost:*"))
(allow network-outbound (remote ip "localhost:*"))
(allow network* (local unix-socket))
(allow network* (remote unix-socket))"#;

pub(super) struct System;

/// The path goes in as a value of its own, never as a part of the profile.
fn value(name: &str, path: &Path) -> OsString {
    let mut value = OsString::from(format!("{name}="));
    value.push(path);
    value
}

impl System {
    pub(super) fn prepare(_home: &Path) -> Result<Self, String> {
        if Path::new(PROGRAM).is_file() {
            Ok(Self)
        } else {
            Err(format!("{PROGRAM} is not there."))
        }
    }

    pub(super) fn command(
        &self,
        line: &str,
        folder: &Path,
        temporary: &Path,
        network: bool,
    ) -> io::Result<(Command, Settings)> {
        let offline = if network { "" } else { OFFLINE };
        let mut command = Command::new(PROGRAM);
        command
            .arg("-p")
            .arg(format!("{PROFILE}{offline}"))
            .arg("-D")
            .arg(value("FOLDER", folder))
            .arg("-D")
            .arg(value("TEMPORARY", temporary))
            .args(["/bin/sh", "-c", line]);
        Ok((command, Vec::new()))
    }
}
