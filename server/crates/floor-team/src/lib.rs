//! The team: it plans a job, works on its parts side by side, checks them, and puts them together in a draft.
//!
//! This is a crate of its own because it needs all the others: the jobs of `floor-core`, the makers of `floor-model`,
//! the folders of `floor-repo` and the tools of `floor-tools`.

mod agent;
mod budget;
mod failures;
mod jobs;
mod live;
mod plan;
pub mod practice;
mod review;
mod schedule;
mod tools;
mod work;

pub use jobs::Team;
pub use live::Models;
pub use work::DRAFT;
