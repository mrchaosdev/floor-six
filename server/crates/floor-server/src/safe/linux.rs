//! Linux: the keyring of the desktop, through `secret-tool` of libsecret. A library for it would bring a whole bus along.

use super::{ApiError, ErrorCode, Result, Safe};
use std::{
    io::{Read, Write},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const SERVICE: &str = "Floor Six 3AM";
/// The desktop may ask the person to open the keyring.
const PATIENCE: Duration = Duration::from_secs(60);
/// At the start nobody is asked anything.
const SOON: Duration = Duration::from_secs(5);

pub struct System;

struct Said {
    good: bool,
    text: String,
    /// Why it did not work. Nothing at all when there is just no such key.
    wrong: bool,
}

/// Without the words of the tool: nobody knows what is in them.
fn closed() -> ApiError {
    ApiError::new(
        ErrorCode::Internal,
        "The place of the system for passwords does not open.",
    )
}

/// The key goes in where others cannot see it, never on the line of the command.
fn run(words: &[&str], key: Option<&str>, patience: Duration) -> Result<Said> {
    let mut child = Command::new("secret-tool")
        .args(words)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|_| closed())?;
    if let Some(mut stdin) = child.stdin.take()
        && let Some(key) = key
    {
        stdin.write_all(key.as_bytes()).map_err(|_| closed())?;
    }
    let end = Instant::now() + patience;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < end => thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(closed());
            }
        }
    };
    let (mut text, mut error) = (String::new(), String::new());
    if let Some(mut out) = child.stdout.take() {
        out.read_to_string(&mut text).map_err(|_| closed())?;
    }
    if let Some(mut out) = child.stderr.take() {
        let _ = out.read_to_string(&mut error);
    }
    Ok(Said {
        good: status.success(),
        text,
        wrong: !error.trim().is_empty(),
    })
}

impl System {
    pub fn open() -> Result<Self> {
        // A key that nobody has: this only shows whether anybody answers.
        let said = run(
            &["lookup", "service", SERVICE, "what", "nothing"],
            None,
            SOON,
        )?;
        if said.wrong { Err(closed()) } else { Ok(Self) }
    }
}

impl Safe for System {
    fn name(&self) -> Option<&str> {
        Some("Linux keyring")
    }

    fn read(&self, what: &str) -> Result<Option<String>> {
        let said = run(
            &["lookup", "service", SERVICE, "what", what],
            None,
            PATIENCE,
        )?;
        match said {
            Said {
                good: true, text, ..
            } => Ok(Some(text)),
            Said { wrong: false, .. } => Ok(None),
            Said { .. } => Err(closed()),
        }
    }

    fn write(&self, what: &str, key: &str) -> Result<()> {
        let label = format!("--label={SERVICE}");
        let words = ["store", &label, "service", SERVICE, "what", what];
        let said = run(&words, Some(key), PATIENCE)?;
        if said.good { Ok(()) } else { Err(closed()) }
    }

    fn forget(&self, what: &str) -> Result<()> {
        let said = run(&["clear", "service", SERVICE, "what", what], None, PATIENCE)?;
        if said.good || !said.wrong {
            Ok(())
        } else {
            Err(closed())
        }
    }
}
