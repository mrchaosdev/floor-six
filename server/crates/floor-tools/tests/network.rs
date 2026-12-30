//! The network of a command of an agent: closed, unless this one command got it. Nothing here goes to the internet:
//! a closed command is sent to a port where nobody is, and an open one only shows its settings.

#![allow(clippy::unwrap_used)]

use floor_tools::{
    run::{self, Order, Ran},
    sandbox::{Holder, NO_NULL, Sandbox},
};
use std::{path::Path, sync::LazyLock, time::Duration};

/// Without a sandbox and, where there is one, with it.
fn both() -> Vec<Option<&'static Sandbox>> {
    static HOLDER: LazyLock<Holder> = LazyLock::new(Holder::for_tests);
    let locked = HOLDER.get();
    // On GitHub a lock that is missing must not look like one that holds.
    if cfg!(windows) || std::env::var_os("FLOOR_NEEDS_LOCK").is_some() {
        assert!(locked.is_ok(), "{:?}", locked.err());
    }
    std::iter::once(None).chain(locked.ok().map(Some)).collect()
}

fn go(sandbox: Option<&Sandbox>, folder: &Path, line: &str, network: bool) -> Ran {
    let order = Order {
        line,
        folder,
        patience: Duration::from_secs(60),
        sandbox,
        network,
    };
    run::run(&order, &|| false, &mut |_| ()).unwrap()
}

#[test]
fn closed_programs_fail_at_once() {
    let folder = tempfile::tempdir().unwrap();
    for sandbox in both() {
        for line in [
            "node -e \"fetch('http://example.invalid').catch((e) => { console.log(e.cause.message); process.exit(1) })\"",
            "npm view floor-six-no-such-package",
            "git ls-remote http://example.invalid/a.git",
        ] {
            let ran = go(sandbox, folder.path(), line, false);
            assert_ne!(ran.code, Some(0), "{line}: {}", ran.text);
            // git says no by its own settings, which stay also when the network is open.
            if !line.starts_with("git") {
                assert!(run::wanted_network(&ran.text), "{line}: {}", ran.text);
            }
        }
    }
}

/// A program that asks nobody and looks at no setting. The address belongs to nobody and is kept for examples.
#[test]
fn a_plain_socket_does_not_get_out_either() {
    let folder = tempfile::tempdir().unwrap();
    for sandbox in both().into_iter().flatten() {
        if sandbox.how().contains(NO_NULL) {
            return;
        }
        assert!(sandbox.blocks_network(), "{}", sandbox.how());
        let line = "node -e \"const s = require('net').connect(9, '192.0.2.1'); s.setTimeout(8000, () => { console.log('waits'); process.exit(3) }); s.on('error', (e) => { console.log(e.code); process.exit(1) })\"";
        let ran = go(Some(sandbox), folder.path(), line, false);
        assert_eq!(ran.code, Some(1), "{}", ran.text);
        assert!(
            ["EPERM", "ENETUNREACH", "EACCES"]
                .iter()
                .any(|code| ran.text.contains(code)),
            "{}",
            ran.text
        );
    }
}

#[test]
fn a_server_on_this_computer_is_still_reached() {
    let folder = tempfile::tempdir().unwrap();
    std::fs::write(
        folder.path().join("near.js"),
        "const http = require('http');
        const server = http.createServer((request, answer) => answer.end('here'));
        server.listen(0, '127.0.0.1', async () => {
          const { port } = server.address();
          for (const host of ['127.0.0.1', 'localhost']) {
            console.log(host, await (await fetch(`http://${host}:${port}`)).text());
          }
          http.get(`http://127.0.0.1:${port}`, (got) => got.on('data', (piece) => {
            console.log('get', String(piece));
            server.close();
          }));
        });",
    )
    .unwrap();
    for sandbox in both() {
        let ran = go(sandbox, folder.path(), "node near.js", false);
        assert_eq!(ran.code, Some(0), "{}", ran.text);
        for wanted in ["127.0.0.1 here", "localhost here", "get here"] {
            assert!(ran.text.contains(wanted), "{}", ran.text);
        }
    }
}

#[test]
fn only_a_closed_command_gets_the_settings() {
    let folder = tempfile::tempdir().unwrap();
    for sandbox in both() {
        // Windows does not tell large letters from small ones here, and one of the shells only prints large ones.
        let closed = go(sandbox, folder.path(), "env", false).text.to_uppercase();
        let open = go(sandbox, folder.path(), "env", true).text.to_uppercase();
        for name in [
            "HTTPS_PROXY=http://127.0.0.1:9",
            "NODE_USE_ENV_PROXY=1",
            "npm_config_offline=true",
            "CARGO_NET_OFFLINE=true",
            "PIP_NO_INDEX=1",
            "GOPROXY=off",
        ] {
            let name = &name.to_uppercase();
            assert!(closed.contains(name), "{name}: {closed}");
            assert!(!open.contains(name), "{name}: {open}");
        }
        assert!(!open.contains("_PROXY="), "{open}");
        // What keeps git from sending and fetching stays.
        assert!(open.contains("GIT_ALLOW_PROTOCOL=NONE"), "{open}");
    }
}
