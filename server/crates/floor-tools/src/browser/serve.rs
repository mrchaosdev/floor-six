//! The only thing that the browser of an agent can reach: one folder of its copy, under `http://localhost`. The browser
//! takes this for its proxy, so every address it wants goes through here, and all others are turned away.

use floor_repo::root::Root;
use percent_encoding::percent_decode_str;
use std::{
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream},
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use crate::policy::is_secret;

/// Of one file.
const LARGEST: u64 = 50 * 1024 * 1024;
const LONGEST_HEAD: u64 = 32 * 1024;
const PATIENCE: Duration = Duration::from_secs(10);

pub struct Serving {
    pub at: SocketAddr,
    over: Arc<AtomicBool>,
}

impl Drop for Serving {
    fn drop(&mut self) {
        self.over.store(true, Ordering::Relaxed);
        // It waits for somebody to come.
        drop(TcpStream::connect(self.at));
    }
}

fn kind(path: &str) -> &'static str {
    let end = path.rsplit('.').next().unwrap_or_default().to_lowercase();
    match end.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" | "webmanifest" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "wasm" => "application/wasm",
        "txt" | "md" | "csv" => "text/plain; charset=utf-8",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

/// The path behind `http://localhost`, or nothing when the browser wants to go somewhere else.
fn inside(target: &str) -> Option<String> {
    let rest = target.strip_prefix("http://localhost")?;
    let rest = rest.strip_prefix(":80").unwrap_or(rest);
    let path = rest.split(['?', '#']).next().unwrap_or_default();
    if !path.is_empty() && !path.starts_with('/') {
        return None;
    }
    let path = percent_decode_str(path).decode_utf8().ok()?;
    Some(path.trim_start_matches('/').to_owned())
}

fn is_file(place: &std::path::Path) -> bool {
    place.is_file()
}

/// The file for a path, and its name. A folder stands for its `index.html`. A path without an ending that is no file
/// belongs to a page that makes its own addresses, so the first page answers.
fn find(root: &Root, folder: &str, path: &str) -> Option<(PathBuf, String)> {
    let full = |path: &str| format!("{folder}/{path}");
    let last = path.rsplit('/').next().unwrap_or_default();
    let mut ways = vec![full(path), full(&format!("{path}/index.html"))];
    if !last.contains('.') {
        ways.push(full("index.html"));
    }
    ways.into_iter().find_map(|name| {
        // A link could lead to a secret under another name, so the real one is asked about as well.
        let place = root.real(&name).ok().filter(|place| is_file(place))?;
        let real = root.name(&place)?;
        (!is_secret(&name) && !is_secret(&real)).then_some((place, name))
    })
}

fn answer(
    stream: &mut TcpStream,
    status: &str,
    kind: &str,
    body: &[u8],
    head: bool,
) -> io::Result<()> {
    write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    )?;
    if !head {
        stream.write_all(body)?;
    }
    stream.flush()?;
    // Hanging up at once can take back what is still on its way, so the other side hangs up first.
    stream.shutdown(Shutdown::Write)?;
    let mut rest = [0; 1024];
    while stream.read(&mut rest).is_ok_and(|n| n > 0) {}
    Ok(())
}

fn one(mut stream: TcpStream, root: &Root, folder: &str) -> io::Result<()> {
    stream.set_read_timeout(Some(PATIENCE))?;
    stream.set_write_timeout(Some(PATIENCE))?;
    let mut lines = BufReader::new(stream.try_clone()?.take(LONGEST_HEAD));
    let mut first = String::new();
    lines.read_line(&mut first)?;
    let mut line = String::new();
    while lines.read_line(&mut line)? > 2 {
        line.clear();
    }
    let mut words = first.split_whitespace();
    let (how, target) = (
        words.next().unwrap_or_default(),
        words.next().unwrap_or_default(),
    );
    let text = "text/plain; charset=utf-8";
    let head = how == "HEAD";
    let Some(path) = inside(target) else {
        return answer(
            &mut stream,
            "403 Forbidden",
            text,
            b"Only the project itself.",
            head,
        );
    };
    if how != "GET" && !head {
        return answer(
            &mut stream,
            "405 Method Not Allowed",
            text,
            b"There are only files here.",
            head,
        );
    }
    let Some((place, name)) = find(root, folder, &path) else {
        return answer(
            &mut stream,
            "404 Not Found",
            text,
            b"There is no such file.",
            head,
        );
    };
    let mut body = Vec::new();
    fs::File::open(place)?
        .take(LARGEST)
        .read_to_end(&mut body)?;
    answer(&mut stream, "200 OK", kind(&name), &body, head)
}

/// Serves `folder` of the project until the answer is dropped.
pub fn serve(root: &Root, folder: &str) -> io::Result<Serving> {
    let door = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    let at = door.local_addr()?;
    let over = Arc::new(AtomicBool::new(false));
    let (root, folder, ends) = (root.clone(), folder.to_owned(), over.clone());
    thread::spawn(move || {
        for stream in door.incoming() {
            if ends.load(Ordering::Relaxed) {
                break;
            }
            let Ok(stream) = stream else { continue };
            let (root, folder) = (root.clone(), folder.clone());
            // A browser that hangs up is no trouble of ours.
            thread::spawn(move || drop(one(stream, &root, &folder)));
        }
    });
    Ok(Serving { at, over })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ask(at: SocketAddr, line: &str) -> String {
        let mut stream = TcpStream::connect(at).unwrap();
        write!(stream, "{line} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
        let mut text = String::new();
        stream
            .read_to_string(&mut text)
            .unwrap_or_else(|error| panic!("{line}: {error}, {text}"));
        text
    }

    #[test]
    fn only_the_folder_itself_can_be_reached() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("dist/blog")).unwrap();
        let put = |name: &str, text: &str| fs::write(dir.path().join(name), text).unwrap();
        put("dist/index.html", "first");
        put("dist/blog/index.html", "blog");
        put("dist/a b.js", "code");
        put("dist/.env", "SECRET");
        put("outside.txt", "outside");
        let serving = serve(&Root::new(dir.path()).unwrap(), "dist").unwrap();
        let get = |path: &str| ask(serving.at, &format!("GET http://localhost{path}"));
        assert!(get("/").ends_with("first"));
        assert!(get("/blog").ends_with("blog"));
        assert!(get("/a%20b.js?x=1").contains("text/javascript"));
        assert!(get("/some/way").ends_with("first"));
        for path in ["/.env", "/../outside.txt", "/%2e%2e/outside.txt", "/no.js"] {
            assert!(get(path).starts_with("HTTP/1.1 404"), "{path}");
        }
        for line in [
            "GET http://example.com/",
            "GET http://localhost.evil.com/",
            "GET http://localhost:3000/",
            "GET http://127.0.0.1/",
            "CONNECT localhost:443",
            "GET /",
        ] {
            assert!(ask(serving.at, line).starts_with("HTTP/1.1 403"), "{line}");
        }
        assert!(ask(serving.at, "POST http://localhost/").starts_with("HTTP/1.1 405"));
    }
}
