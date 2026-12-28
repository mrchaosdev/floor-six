//! Systems without a way that is built here.

use super::Settings;
use std::{io, path::Path, process::Command};

pub(super) const HOW: &str = "";
pub(super) const BLOCKS_NETWORK: bool = false;

pub(super) struct System;

impl System {
    pub(super) fn prepare(_home: &Path) -> Result<Self, String> {
        Err("There is no sandbox for this system.".into())
    }

    pub(super) fn command(
        &self,
        _line: &str,
        _folder: &Path,
        _temporary: &Path,
        _network: bool,
    ) -> io::Result<(Command, Settings)> {
        Err(io::Error::other("There is no sandbox for this system."))
    }
}
