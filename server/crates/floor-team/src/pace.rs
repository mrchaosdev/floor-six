//! How many work at the same time. An address with a tight limit on questions, or a small computer, wants fewer.

use crate::live::lock;
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Pace},
};
use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
};

const USUAL: Pace = Pace { agents: 3, jobs: 3 };
/// More of them mostly wait for each other, and for the computer.
const MOST: u32 = 6;

pub struct Paces {
    file: PathBuf,
    now: Mutex<Pace>,
}

fn is_good(pace: &Pace) -> bool {
    [pace.agents, pace.jobs]
        .iter()
        .all(|one| (1..=MOST).contains(one))
}

impl Paces {
    /// In our own folder. What cannot be read there is the usual pace: nothing is lost with it.
    pub fn new(data: &Path) -> Self {
        let file = data.join("pace.json");
        let kept = fs::read(&file).ok();
        let kept = kept.and_then(|text| serde_json::from_slice(&text).ok());
        let now = Mutex::new(kept.filter(is_good).unwrap_or(USUAL));
        Self { file, now }
    }

    pub fn now(&self) -> Pace {
        lock(&self.now).clone()
    }

    /// For whatever begins from now on. Who is at work goes on.
    pub fn set(&self, wanted: Pace) -> Result<()> {
        if !is_good(&wanted) {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "Between 1 and 6 can work at the same time.",
            ));
        }
        let mut now = lock(&self.now);
        let new = self.file.with_extension("new");
        fs::write(&new, serde_json::to_vec(&wanted).map_err(io::Error::other)?)?;
        floor_repo::write::rename(&new, &self.file)?;
        *now = wanted;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pace_is_kept_and_nonsense_is_not() {
        let data = tempfile::tempdir().unwrap();
        let paces = Paces::new(data.path());
        assert_eq!(paces.now(), USUAL);
        for (agents, jobs) in [(0, 3), (3, 0), (7, 1), (1, 7)] {
            assert!(paces.set(Pace { agents, jobs }).is_err());
        }
        let slow = Pace { agents: 1, jobs: 2 };
        paces.set(slow.clone()).unwrap();
        assert_eq!(Paces::new(data.path()).now(), slow);
        fs::write(data.path().join("pace.json"), r#"{"agents":99,"jobs":1}"#).unwrap();
        assert_eq!(Paces::new(data.path()).now(), USUAL);
    }
}
