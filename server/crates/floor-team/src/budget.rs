//! The most money for all jobs of a day together. The one for a single job belongs to the job.
//!
//! A day is the last 24 hours: that needs no clock of the person, and a job in the night does not get two of them.
//! What a call costs is only known when it is over. So whoever is in the middle of one when the limit is reached may go
//! a little over it, and nobody begins another one.

use crate::live::{lock, now};
use floor_core::{
    problem::Result,
    store::Store,
    wire::{ApiError, DayLimit, ErrorCode, Spend},
};
use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

const DAY: u64 = 24 * 60 * 60 * 1000;

pub struct Budget {
    store: Arc<Store>,
    file: PathBuf,
    /// What the person set. An error when the file cannot be read: then nobody knows that there is no limit.
    most: Mutex<Result<Option<f64>>>,
}

fn read(file: &Path) -> Result<Option<f64>> {
    let text = match fs::read(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        text => text?,
    };
    let most: Option<f64> = serde_json::from_slice(&text).map_err(|error| {
        ApiError::new(
            ErrorCode::Budget,
            "The limit for a day cannot be read. Set it again.",
        )
        .with(error)
    })?;
    check(most)?;
    Ok(most)
}

fn check(most: Option<f64>) -> Result<()> {
    if most.is_some_and(|one| !one.is_finite() || one <= 0.0) {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "The limit has to be more than nothing.",
        ));
    }
    Ok(())
}

/// Whether one more question fits below the limit.
pub fn fits(most: f64, spent: &Spend, whose: &str) -> Result<()> {
    let why = match spent.usd {
        None => {
            "Nobody knows the price of a model that was used, so the limit cannot be kept.".into()
        }
        Some(usd) if usd >= most => format!("The limit for {whose} is reached."),
        Some(_) => return Ok(()),
    };
    Err(ApiError::new(ErrorCode::Budget, why))
}

impl Budget {
    /// In our own folder.
    pub fn new(store: Arc<Store>, data: &Path) -> Self {
        let file = data.join("limit.json");
        let most = Mutex::new(read(&file));
        Self { store, file, most }
    }

    pub fn most(&self) -> Result<Option<f64>> {
        lock(&self.most).clone()
    }

    pub fn now(&self) -> Result<DayLimit> {
        Ok(DayLimit {
            usd: self.most()?,
            spend: self.store.spent_since(now().saturating_sub(DAY))?,
        })
    }

    /// From the next question on, also for jobs that are going on. Nothing takes the limit away.
    pub fn set(&self, wanted: Option<f64>) -> Result<()> {
        check(wanted)?;
        let mut most = lock(&self.most);
        let new = self.file.with_extension("new");
        fs::write(&new, serde_json::to_vec(&wanted).map_err(io::Error::other)?)?;
        floor_repo::write::rename(&new, &self.file)?;
        *most = Ok(wanted);
        Ok(())
    }

    /// Whether anybody may ask a model today.
    pub fn may_spend(&self) -> Result<()> {
        let Some(most) = self.most()? else {
            return Ok(());
        };
        let spent = self.store.spent_since(now().saturating_sub(DAY))?;
        fits(most, &spent, "today")
    }
}
