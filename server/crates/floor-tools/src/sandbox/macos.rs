//! macOS: `sandbox-exec` with a profile that refuses every write outside the folder and the temporary folder.

use super::Settings;
use std::{ffi::OsString, io, path::Path, process::Command};

pub(super) const HOW: &str = "macOS refuses writes of agents outside their own folder and their own temporary folder (sandbox-exec). Reading files and the network are not blocked.";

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
    ) -> io::Result<(Command, Settings)> {
        let mut command = Command::new(PROGRAM);
        command
            .args(["-p", PROFILE, "-D"])
            .arg(value("FOLDER", folder))
            .arg("-D")
            .arg(value("TEMPORARY", temporary))
            .args(["/bin/sh", "-c", line]);
        Ok((command, Vec::new()))
    }
}
