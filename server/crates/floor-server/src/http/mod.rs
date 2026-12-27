//! The addresses.

use axum::{Json, Router, routing::get};
use floor_core::wire::{Health, Sandbox};

pub fn router() -> Router {
    Router::new().route("/api/dev/health", get(health))
}

async fn health() -> Json<Health> {
    Json(Health {
        version: env!("CARGO_PKG_VERSION").into(),
        os: std::env::consts::OS.into(),
        sandbox: Sandbox {
            available: false,
            how: "Not built yet: agents are only kept in their folder by the checks of the server."
                .into(),
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{Body, to_bytes},
        http::{Request, StatusCode},
    };
    use tower::ServiceExt;

    #[tokio::test]
    async fn health_gives_the_version() {
        let request = Request::get("/api/dev/health").body(Body::empty()).unwrap();
        let answer = router().oneshot(request).await.unwrap();
        assert_eq!(answer.status(), StatusCode::OK);
        let body = to_bytes(answer.into_body(), 10_000).await.unwrap();
        let health: Health = serde_json::from_slice(&body).unwrap();
        assert_eq!(health.version, env!("CARGO_PKG_VERSION"));
    }
}
