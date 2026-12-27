//! Who may talk to the server. Any page in the browser can reach `127.0.0.1`, so being on this computer proves nothing.

use crate::http::{App, reply::Failure};
use axum::{
    extract::{Request, State},
    http::{HeaderMap, HeaderName, Uri, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use floor_core::wire::{ApiError, ErrorCode};
use std::{hint::black_box, sync::Arc};

/// What the page sends its token in.
pub const TOKEN: &str = "x-floor-six-token";

pub struct Guard {
    port: u16,
    token: String,
}

/// Takes the same time wherever the two differ, so the time says nothing about the token.
fn same(given: &str, token: &str) -> bool {
    let differs = given
        .bytes()
        .zip(token.bytes())
        .fold(0, |differs, (a, b)| black_box(differs | (a ^ b)));
    given.len() == token.len() && differs == 0
}

/// The value of a header that must be there once at most. Two of them are a trick.
fn only(headers: &HeaderMap, name: HeaderName) -> Result<Option<&str>, ()> {
    let mut all = headers.get_all(name).iter();
    match (all.next(), all.next()) {
        (None, _) => Ok(None),
        (Some(one), None) => one.to_str().map(Some).map_err(|_| ()),
        _ => Err(()),
    }
}

/// A browser cannot send a header of its own with a WebSocket, so the token comes as one of the protocols.
fn token(headers: &HeaderMap) -> Option<&str> {
    let socket = headers
        .get(header::UPGRADE)
        .is_some_and(|what| what.as_bytes().eq_ignore_ascii_case(b"websocket"));
    let sent = headers.get(TOKEN).and_then(|value| value.to_str().ok());
    sent.or_else(|| {
        headers
            .get_all(header::SEC_WEBSOCKET_PROTOCOL)
            .iter()
            .filter(|_| socket)
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(','))
            .find_map(|one| one.trim().strip_prefix("token."))
    })
    .filter(|token| !token.is_empty())
}

impl Guard {
    pub fn new(port: u16, token: String) -> Self {
        Self { port, token }
    }

    fn is_me(&self, host: &str) -> bool {
        ["127.0.0.1", "localhost"]
            .iter()
            .any(|name| host.eq_ignore_ascii_case(&format!("{name}:{}", self.port)))
    }

    /// A page of somebody else, or an address of theirs that was made to point here.
    fn stranger(&self, uri: &Uri, headers: &HeaderMap) -> Option<ApiError> {
        let host = only(headers, header::HOST).ok().flatten();
        let named = uri.authority().map(|name| name.as_str());
        if !host.is_some_and(|host| self.is_me(host)) || !named.is_none_or(|name| self.is_me(name))
        {
            return Some(ApiError::new(
                ErrorCode::ForeignHost,
                "This address is not the one of the server.",
            ));
        }
        let known = match only(headers, header::ORIGIN) {
            Ok(None) => true,
            Ok(Some(origin)) => origin
                .strip_prefix("http://")
                .is_some_and(|host| self.is_me(host)),
            Err(()) => false,
        };
        (!known).then(|| {
            ApiError::new(
                ErrorCode::ForeignOrigin,
                "Only the page of the server may call it.",
            )
        })
    }

    fn refuse(&self, uri: &Uri, headers: &HeaderMap) -> Option<ApiError> {
        if let Some(stranger) = self.stranger(uri, headers) {
            return Some(stranger);
        }
        let path = uri.path();
        if !path.starts_with("/api/") || path == "/api/dev/health" {
            return None;
        }
        match token(headers) {
            None => Some(ApiError::new(ErrorCode::NoToken, "The token is missing.")),
            Some(given) if !same(given, &self.token) => Some(ApiError::new(
                ErrorCode::BadToken,
                "The token is of another run of the server.",
            )),
            Some(_) => None,
        }
    }
}

pub async fn stand(State(app): State<Arc<App>>, request: Request, next: Next) -> Response {
    match app.guard.refuse(request.uri(), request.headers()) {
        Some(why) => Failure(why).into_response(),
        None => next.run(request).await,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ask(path: &str, headers: &[(&'static str, &str)]) -> Option<ErrorCode> {
        let mut all = HeaderMap::new();
        for (name, value) in headers {
            all.append(*name, value.parse().unwrap());
        }
        let guard = Guard::new(4777, "secret".into());
        guard
            .refuse(&path.parse().unwrap(), &all)
            .map(|error| error.code)
    }

    const ME: (&str, &str) = ("host", "127.0.0.1:4777");
    const KEY: (&str, &str) = (TOKEN, "secret");
    const LIST: &str = "/api/dev/projects";

    #[test]
    fn the_page_itself_comes_in() {
        assert_eq!(ask(LIST, &[ME, KEY]), None);
        assert_eq!(ask(LIST, &[("host", "localhost:4777"), KEY]), None);
        assert_eq!(
            ask(LIST, &[ME, KEY, ("origin", "http://127.0.0.1:4777")]),
            None
        );
        assert_eq!(ask("/learn/", &[ME]), None);
    }

    #[test]
    fn an_address_that_was_made_to_point_here_is_refused() {
        for host in [
            "evil.example:4777",
            "127.0.0.1",
            "127.0.0.1:80",
            "localhost.evil.example:4777",
            "127.0.0.1:4777.evil.example",
            "0.0.0.0:4777",
            "[::1]:4777",
            "",
        ] {
            for path in [LIST, "/api/dev/health", "/"] {
                assert_eq!(
                    ask(path, &[("host", host), KEY]),
                    Some(ErrorCode::ForeignHost),
                    "{host} {path}"
                );
            }
        }
        assert_eq!(ask(LIST, &[KEY]), Some(ErrorCode::ForeignHost));
        let two = [ME, ("host", "evil.example"), KEY];
        assert_eq!(ask(LIST, &two), Some(ErrorCode::ForeignHost));
        let whole = "http://evil.example/api/dev/projects";
        assert_eq!(ask(whole, &[ME, KEY]), Some(ErrorCode::ForeignHost));
    }

    #[test]
    fn a_page_of_somebody_else_is_refused_before_its_token_is_looked_at() {
        for origin in [
            "https://example.com",
            "null",
            "http://127.0.0.1:5173",
            "https://127.0.0.1:4777",
            "http://127.0.0.1:4777.evil.example",
            "",
        ] {
            for path in [LIST, "/api/dev/health"] {
                assert_eq!(
                    ask(path, &[ME, ("origin", origin)]),
                    Some(ErrorCode::ForeignOrigin),
                    "{origin}"
                );
            }
        }
    }

    #[test]
    fn a_token_is_needed_for_everything_but_health() {
        assert_eq!(ask("/api/dev/health", &[ME]), None);
        assert_eq!(ask(LIST, &[ME]), Some(ErrorCode::NoToken));
        assert_eq!(ask(LIST, &[ME, (TOKEN, "")]), Some(ErrorCode::NoToken));
        for wrong in ["secre", "secrets", "Secret", "x"] {
            assert_eq!(
                ask(LIST, &[ME, (TOKEN, wrong)]),
                Some(ErrorCode::BadToken),
                "{wrong}"
            );
        }
    }

    #[test]
    fn a_socket_brings_its_token_as_a_protocol() {
        let path = "/api/dev/terminals/t1/socket";
        let up = ("upgrade", "websocket");
        let with = |protocol| ("sec-websocket-protocol", protocol);
        assert_eq!(ask(path, &[ME, up, with("floor-six, token.secret")]), None);
        assert_eq!(
            ask(path, &[ME, up, with("floor-six, token.wrong")]),
            Some(ErrorCode::BadToken)
        );
        assert_eq!(
            ask(path, &[ME, up, with("floor-six")]),
            Some(ErrorCode::NoToken)
        );
        // Only for a socket.
        assert_eq!(
            ask(path, &[ME, with("floor-six, token.secret")]),
            Some(ErrorCode::NoToken)
        );
    }
}
