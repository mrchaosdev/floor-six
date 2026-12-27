//! What went wrong, in the shape the page gets. Every part of the server fails with this, so nothing is lost on the way.

use crate::wire::{ApiError, ErrorCode};
use std::{fmt, io};

pub type Result<T> = std::result::Result<T, ApiError>;

impl ApiError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            detail: None,
        }
    }

    /// Adds the words of whoever refused.
    pub fn with(mut self, detail: impl fmt::Display) -> Self {
        self.detail = Some(detail.to_string());
        self
    }
}

impl fmt::Display for ApiError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}", self.message)?;
        match &self.detail {
            Some(detail) => write!(f, " ({detail})"),
            None => Ok(()),
        }
    }
}

impl std::error::Error for ApiError {}

impl From<io::Error> for ApiError {
    fn from(error: io::Error) -> Self {
        let (code, message) = match error.kind() {
            io::ErrorKind::NotFound => (ErrorCode::NotFound, "There is no such file."),
            io::ErrorKind::PermissionDenied => {
                (ErrorCode::NotAllowed, "This computer does not allow it.")
            }
            io::ErrorKind::AlreadyExists => (ErrorCode::Exists, "That name is taken."),
            _ => (ErrorCode::Internal, "This computer could not do it."),
        };
        Self::new(code, message).with(error)
    }
}
