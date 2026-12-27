//! Between what the parts of the server give and what goes over the wire.

use axum::{
    Json,
    body::Bytes,
    extract::{FromRequest, FromRequestParts, Path, Query, Request, rejection::BytesRejection},
    http::{StatusCode, request::Parts},
    response::{IntoResponse, Response},
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use serde::de::DeserializeOwned;

pub struct Failure(pub ApiError);

pub type Answer<T> = std::result::Result<Json<T>, Failure>;
pub type Done = std::result::Result<StatusCode, Failure>;

impl From<ApiError> for Failure {
    fn from(error: ApiError) -> Self {
        Self(error)
    }
}

fn status(code: &ErrorCode) -> StatusCode {
    use ErrorCode::*;
    match code {
        BadRequest => StatusCode::BAD_REQUEST,
        NoToken | BadToken => StatusCode::UNAUTHORIZED,
        Budget => StatusCode::PAYMENT_REQUIRED,
        ForeignHost | ForeignOrigin | Outside | NotAllowed => StatusCode::FORBIDDEN,
        NotFound => StatusCode::NOT_FOUND,
        Changed | Exists | NoGit | GitRefused | NotNow => StatusCode::CONFLICT,
        TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
        NotText => StatusCode::UNSUPPORTED_MEDIA_TYPE,
        BadKey | Offline => StatusCode::BAD_GATEWAY,
        Internal => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        let mut answer = (status(&self.0.code), Json(&self.0)).into_response();
        // For the log, which sees every answer on its way out.
        answer.extensions_mut().insert(self.0);
        answer
    }
}

/// JSON of the page. Unlike the one of the framework, it fails the way the contract says.
pub struct Body<T>(pub T);

pub fn parse<T: DeserializeOwned>(bytes: &[u8]) -> Result<T> {
    serde_json::from_slice(bytes).map_err(|error| {
        ApiError::new(
            ErrorCode::BadRequest,
            "The body is not what is expected here.",
        )
        .with(error)
    })
}

impl<T: DeserializeOwned, S: Send + Sync> FromRequest<S> for Body<T> {
    type Rejection = Failure;

    async fn from_request(request: Request, state: &S) -> std::result::Result<Self, Failure> {
        let bytes = Bytes::from_request(request, state)
            .await
            .map_err(unreadable)?;
        Ok(Self(parse(&bytes)?))
    }
}

/// What is behind the `?`, and what is in the address itself. These fail the way the contract says as well.
pub struct Asked<T>(pub T);
pub struct Named<T>(pub T);

fn unclear(error: impl std::fmt::Display) -> Failure {
    let message = "The address is not what is expected here.";
    Failure(ApiError::new(ErrorCode::BadRequest, message).with(error))
}

impl<T: DeserializeOwned, S: Send + Sync> FromRequestParts<S> for Asked<T> {
    type Rejection = Failure;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &S,
    ) -> std::result::Result<Self, Failure> {
        let Query(asked) = Query::from_request_parts(parts, state)
            .await
            .map_err(unclear)?;
        Ok(Self(asked))
    }
}

impl<T: DeserializeOwned + Send, S: Send + Sync> FromRequestParts<S> for Named<T> {
    type Rejection = Failure;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &S,
    ) -> std::result::Result<Self, Failure> {
        let Path(named) = Path::from_request_parts(parts, state)
            .await
            .map_err(unclear)?;
        Ok(Self(named))
    }
}

pub fn unreadable(error: BytesRejection) -> Failure {
    let code = if error.status() == StatusCode::PAYLOAD_TOO_LARGE {
        ErrorCode::TooLarge
    } else {
        ErrorCode::BadRequest
    };
    Failure(ApiError::new(code, "The body could not be read.").with(error))
}

/// Files and git make a thread wait, so they get one of their own.
pub async fn work<T: Send + 'static>(
    job: impl FnOnce() -> Result<T> + Send + 'static,
) -> std::result::Result<T, Failure> {
    match tokio::task::spawn_blocking(job).await {
        Ok(result) => result.map_err(Failure),
        Err(error) => Err(Failure(
            ApiError::new(ErrorCode::Internal, "Something in the server broke.").with(error),
        )),
    }
}
