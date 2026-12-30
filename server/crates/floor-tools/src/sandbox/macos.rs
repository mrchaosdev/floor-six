//! macOS: `sandbox-exec` with a profile that refuses every write outside the folder and the temporary folder.

use super::{Settings, home};
use std::{ffi::OsString, io, path::Path, process::Command};

pub(super) const HOW: &str = "macOS refuses writes of agents outside their own folder and their own temporary folder (sandbox-exec). It also blocks the network, apart from this computer itself, until you say yes to a command that needs it. Your home folder cannot be read, apart from the tools in it. Other files can.";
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

/// Names can still be asked for one by one, or no program would find its own folder.
const HIDDEN: &str = r#"
(deny file-read-data file-read-xattr (subpath (param "HOME")))
(allow file-read-data file-read-xattr (subpath (param "FOLDER")) (subpath (param "TEMPORARY")))"#;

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
        let home = home::look(folder);
        let mut profile = format!("{PROFILE}{offline}");
        if let Some(home) = &home {
            profile.push_str(HIDDEN);
            for n in 0..home.open.len() {
                profile.push_str(&format!(
                    "\n(allow file-read-data file-read-xattr (subpath (param \"OPEN{n}\")))"
                ));
            }
        }
        let mut command = Command::new(PROGRAM);
        command.arg("-p").arg(profile);
        if let Some(home) = &home {
            command.arg("-D").arg(value("HOME", &home.hidden));
            for (n, open) in home.open.iter().enumerate() {
                command.arg("-D").arg(value(&format!("OPEN{n}"), open));
            }
        }
        command
            .arg("-D")
            .arg(value("FOLDER", folder))
            .arg("-D")
            .arg(value("TEMPORARY", temporary))
            .args(["/bin/sh", "-c", line]);
        Ok((command, Vec::new()))
    }
}
