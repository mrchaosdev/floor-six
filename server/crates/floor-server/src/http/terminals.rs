//! The addresses of terminals, and the socket that carries what is typed and printed.

use super::{
    App,
    reply::{Answer, Body, Done, Failure, Named, work},
};
use axum::{
    Json,
    body::Bytes,
    extract::{
        State, WebSocketUpgrade,
        ws::{Message, WebSocket, rejection::WebSocketUpgradeRejection},
    },
    http::StatusCode,
    response::Response,
};
use floor_core::wire::{ApiError, ErrorCode, OpenTerminal, Terminal, TerminalIn, TerminalOut};
use floor_tools::pty::{Over, Tab};
use std::{sync::Arc, time::Duration};
use tokio::{
    sync::{broadcast::error::RecvError, watch},
    time::timeout,
};

/// A page that takes nothing for this long is gone.
const PATIENCE: Duration = Duration::from_secs(20);
/// Somebody may paste a whole file.
const LONGEST: usize = 16 * 1024 * 1024;

type Here = State<Arc<App>>;

pub async fn list(State(app): Here) -> Json<Vec<Terminal>> {
    Json(app.terminals.list())
}

pub async fn open(State(app): Here, Body(wanted): Body<OpenTerminal>) -> Answer<Terminal> {
    let about = work(move || {
        let root = app.projects.root(&wanted.project)?;
        app.terminals.open(&wanted, root.dir())
    });
    Ok(Json(about.await?))
}

pub async fn close(State(app): Here, Named(id): Named<String>) -> Done {
    work(move || app.terminals.close(&id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn socket(
    State(app): Here,
    Named(id): Named<String>,
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Result<Response, Failure> {
    let tab = app.terminals.get(&id)?;
    let upgrade = upgrade.map_err(|error| {
        ApiError::new(ErrorCode::BadRequest, "A WebSocket is expected here.").with(error)
    })?;
    Ok(upgrade
        .protocols(["floor-six"])
        .max_message_size(LONGEST)
        .max_frame_size(LONGEST)
        .on_upgrade(move |socket| async move {
            carry(socket, &tab, app).await;
        }))
}

/// Until the page leaves, the shell ends, or the page cannot keep up. It then connects again and gets the last part.
async fn carry(mut socket: WebSocket, tab: &Tab, app: Arc<App>) {
    let mut over = tab.over();
    let mut stop = app.stop.subscribe();
    let (again, mut printed) = tab.attach();
    if !again.is_empty() && !send(&mut socket, Message::Binary(again.into())).await {
        return;
    }
    loop {
        tokio::select! {
            () = stopping(&mut stop) => break,
            text = printed.recv() => match text {
                Ok(text) => {
                    if !send(&mut socket, Message::Binary(Bytes::copy_from_slice(&text))).await {
                        return;
                    }
                }
                Err(RecvError::Lagged(_) | RecvError::Closed) => break,
            },
            said = socket.recv() => match said {
                Some(Ok(Message::Text(text))) => match serde_json::from_str(&text) {
                    Ok(TerminalIn::Input { text }) => tab.input(text).await,
                    Ok(TerminalIn::Resize { cols, rows }) => tab.resize(cols, rows),
                    Err(_) => {}
                },
                Some(Ok(Message::Close(_)) | Err(_)) | None => return,
                Some(Ok(_)) => {}
            },
            code = ended(&mut over) => {
                // The last words were printed before the end was told, and still go first.
                while let Ok(text) = printed.try_recv() {
                    if !send(&mut socket, Message::Binary(Bytes::copy_from_slice(&text))).await {
                        return;
                    }
                }
                if let Ok(text) = serde_json::to_string(&TerminalOut::Exit { code }) {
                    send(&mut socket, Message::Text(text.into())).await;
                }
                break;
            }
        }
    }
    let _ = timeout(PATIENCE, socket.send(Message::Close(None))).await;
}

async fn stopping(stop: &mut watch::Receiver<bool>) {
    let _ = stop.wait_for(|stop| *stop).await;
}

async fn ended(over: &mut watch::Receiver<Over>) -> Option<i32> {
    let code = over.wait_for(Option::is_some).await;
    code.ok().and_then(|code| *code).flatten()
}

async fn send(socket: &mut WebSocket, message: Message) -> bool {
    matches!(timeout(PATIENCE, socket.send(message)).await, Ok(Ok(())))
}
