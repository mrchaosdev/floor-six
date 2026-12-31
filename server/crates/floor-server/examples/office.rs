//! Only the office, for `test/run.mjs`: the same tests go through this server and the one in `src/server/`. The test says
//! with every question which settings the server has and who asks, so it is not for anything else.

use axum::{Router, extract::Request, routing::any};
use floor_server::classic::{Office, handle};
use std::{collections::HashMap, error::Error, sync::Arc};
use tokio::{net::TcpListener, sync::watch};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let office = Office::new()?;
    let (_never, stop) = watch::channel(false);
    let answer = async move |mut request: Request| {
        let headers = request.headers_mut();
        let mut take = |name: &str| {
            let value = headers.remove(name);
            value.and_then(|value| value.to_str().ok().map(ToOwned::to_owned))
        };
        let env: HashMap<String, String> = take("x-test-env")
            .and_then(|env| serde_json::from_str(&env).ok())
            .unwrap_or_default();
        let who = take("x-test-caller").unwrap_or_default();
        let office = office.with_env(Arc::new(move |name| env.get(name).cloned()));
        handle(office, &who, stop, request).await
    };
    let line = TcpListener::bind(("127.0.0.1", 0)).await?;
    println!("{}", line.local_addr()?.port());
    axum::serve(line, Router::new().fallback(any(answer))).await?;
    Ok(())
}
