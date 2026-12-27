use super::*;
use axum::{
    body::to_bytes,
    http::{Method, StatusCode},
};
use serde_json::{Value, json};
use std::{fs, path::Path};
use tempfile::TempDir;
use tower::ServiceExt;

/// Nothing is thrown away here, only noted as refused.
struct NoBin;
impl Bin for NoBin {
    fn throw(&self, _: &Path) -> Result<(), String> {
        Err("no bin in tests".into())
    }
}

struct Server {
    router: Router,
    all: TempDir,
}

fn server() -> Server {
    let all = tempfile::tempdir().unwrap();
    let page = all.path().join("page");
    fs::create_dir_all(page.join("learn")).unwrap();
    fs::create_dir_all(page.join("assets")).unwrap();
    fs::write(page.join("index.html"), "home").unwrap();
    fs::write(page.join("learn/index.html"), "learn").unwrap();
    fs::write(page.join("404.html"), "not here").unwrap();
    fs::write(page.join("assets/a.js"), "1").unwrap();
    fs::write(all.path().join("secret.txt"), "secret").unwrap();
    let guard = Guard::new(4777, "key".into());
    let page = Some(Root::new(&page).unwrap());
    let data = all.path().join("data");
    let app = App::new(guard, "run".into(), page, &data, Box::new(NoBin));
    Server {
        router: router(Arc::new(app)),
        all,
    }
}

impl Server {
    async fn raw(&self, method: Method, path: &str, body: Body) -> Response {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .header("host", "127.0.0.1:4777")
            .header(guard::TOKEN, "key")
            .body(body)
            .unwrap();
        self.router.clone().oneshot(request).await.unwrap()
    }

    async fn call(&self, method: Method, path: &str, body: Value) -> (u16, Value) {
        let body = Body::from(body.to_string());
        let answer = self.raw(method, &format!("/api/dev{path}"), body).await;
        let status = answer.status().as_u16();
        let bytes = to_bytes(answer.into_body(), 1 << 24).await.unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    async fn get(&self, path: &str) -> (u16, String, String) {
        let answer = self.raw(Method::GET, path, Body::empty()).await;
        let status = answer.status().as_u16();
        let kind = answer
            .headers()
            .get(header::CONTENT_TYPE)
            .map_or("", |kind| kind.to_str().unwrap())
            .to_owned();
        let bytes = to_bytes(answer.into_body(), 1 << 24).await.unwrap();
        (status, kind, String::from_utf8(bytes.to_vec()).unwrap())
    }
}

#[tokio::test]
async fn the_page_and_its_sub_pages_are_served() {
    let server = server();
    let (status, kind, text) = server.get("/").await;
    assert_eq!((status, text.as_str()), (200, "home"));
    assert_eq!(kind, "text/html; charset=utf-8");
    assert_eq!(server.get("/learn/").await.2, "learn");
    assert_eq!(server.get("/assets/a.js").await.0, 200);
    let answer = server
        .raw(Method::GET, "/learn?lang=vi", Body::empty())
        .await;
    assert_eq!(answer.status(), StatusCode::PERMANENT_REDIRECT);
    assert_eq!(answer.headers()[header::LOCATION], "/learn/?lang=vi");
    for path in [
        "/nope",
        "/assets/",
        "/assets/nope.js",
        "/../secret.txt",
        "/%2e%2e/secret.txt",
        "/..%2fsecret.txt",
        "/..%5csecret.txt",
        "/learn/%2e%2e/%2e%2e/secret.txt",
        "/%00",
        "/%ff",
        "//secret.txt",
        "/C:/Windows/win.ini",
    ] {
        let (status, _, text) = server.get(path).await;
        assert_eq!((status, text.as_str()), (404, "not here"), "{path}");
    }
}

#[tokio::test]
async fn health_gives_the_version_and_strangers_get_nothing() {
    let server = server();
    let (status, health) = server.call(Method::GET, "/health", Value::Null).await;
    assert_eq!(status, 200);
    assert_eq!(health["version"], env!("CARGO_PKG_VERSION"));
    let request = Request::get("/api/dev/projects")
        .header("host", "127.0.0.1:4777")
        .body(Body::empty())
        .unwrap();
    let answer = server.router.clone().oneshot(request).await.unwrap();
    assert_eq!(answer.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn every_failure_is_an_api_error() {
    let server = server();
    let fails = [
        (Method::GET, "/nope", json!(null), 404, "notFound"),
        (Method::DELETE, "/projects", json!(null), 404, "notFound"),
        (Method::POST, "/projects", json!({}), 400, "badRequest"),
        (
            Method::POST,
            "/projects",
            json!({"path": "x"}),
            400,
            "badRequest",
        ),
        (
            Method::GET,
            "/projects/p9/tree",
            json!(null),
            404,
            "notFound",
        ),
        (
            Method::GET,
            "/events?after=x",
            json!(null),
            400,
            "badRequest",
        ),
        (
            Method::DELETE,
            "/terminals/t9",
            json!(null),
            404,
            "notFound",
        ),
        (
            Method::GET,
            "/terminals/t9/socket",
            json!(null),
            404,
            "notFound",
        ),
        (Method::POST, "/jobs", json!({}), 409, "notNow"),
        (Method::PUT, "/keys/claude", json!({}), 409, "notNow"),
    ];
    for (method, path, body, status, code) in fails {
        let (got, error) = server.call(method, path, body).await;
        assert_eq!((got, &error["code"]), (status, &json!(code)), "{path}");
    }
    let long = Body::from(vec![b' '; LARGEST_BODY + 1]);
    let answer = server.raw(Method::POST, "/api/dev/projects", long).await;
    assert_eq!(answer.status(), StatusCode::PAYLOAD_TOO_LARGE);
    let (_, keys) = server.call(Method::GET, "/keys", Value::Null).await;
    assert_eq!(keys, json!([]));
}

#[tokio::test]
async fn a_file_is_opened_saved_and_searched() {
    let server = server();
    let project = server.all.path().join("dự án");
    fs::create_dir(&project).unwrap();
    fs::write(project.join("a.txt"), "một\r\n").unwrap();
    let path = project.to_str().unwrap();
    let (_, opened) = server
        .call(Method::POST, "/projects", json!({ "path": path }))
        .await;
    assert_eq!(
        (&opened["id"], &opened["git"]),
        (&json!("p1"), &Value::Null)
    );
    let (_, file) = server
        .call(Method::GET, "/projects/p1/file?path=a.txt", Value::Null)
        .await;
    assert_eq!(
        (&file["text"], &file["eol"]),
        (&json!("một\n"), &json!("crlf"))
    );
    let save = json!({"path": "a.txt", "text": "hai\n", "stamp": file["stamp"]});
    let (status, _) = server
        .call(Method::PUT, "/projects/p1/file", save.clone())
        .await;
    assert_eq!(status, 200);
    let (status, error) = server.call(Method::PUT, "/projects/p1/file", save).await;
    assert_eq!((status, &error["code"]), (409, &json!("changed")));
    let (_, hits) = server
        .call(Method::GET, "/projects/p1/search?q=HAI", Value::Null)
        .await;
    assert_eq!(hits["hits"][0]["line"], 1);
    let (status, error) = server
        .call(Method::POST, "/projects/p1/git/status", Value::Null)
        .await;
    assert_eq!((status, &error["code"]), (409, &json!("noGit")));
    let gone = json!({"path": "a.txt"});
    let (status, _) = server
        .call(Method::POST, "/projects/p1/entries/trash", gone)
        .await;
    assert_eq!(status, 403);
    assert!(project.join("a.txt").exists());
}
