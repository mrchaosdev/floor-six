use super::*;
use axum::{
    body::to_bytes,
    http::{Method, StatusCode},
    routing::any,
};
use futures_util::StreamExt;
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
    app: Arc<App>,
    router: Router,
    all: TempDir,
}

fn server() -> Server {
    playing(None)
}

fn playing(fake: Option<Fake>) -> Server {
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
    let log = Arc::new(Log::new(&data));
    log.hide("key-of-this-run");
    let app = App::new(guard, "run".into(), page, &data, Box::new(NoBin), log, fake);
    let app = Arc::new(app);
    Server {
        router: router(app.clone()),
        app,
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
    // What is true on this computer, and why not when it is not.
    let locked = health["sandbox"]["available"].as_bool().unwrap();
    assert!(locked || !cfg!(windows), "{health}");
    assert!(!health["sandbox"]["how"].as_str().unwrap().is_empty());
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
        (
            Method::GET,
            "/projects/p1/file?path=a&path=b",
            json!(null),
            400,
            "badRequest",
        ),
        (
            Method::GET,
            "/projects/%ff/tree",
            json!(null),
            400,
            "badRequest",
        ),
        (Method::POST, "/jobs", json!({}), 400, "badRequest"),
        (Method::PUT, "/keys/claude", json!({}), 400, "badRequest"),
        (
            Method::PUT,
            "/keys/other",
            json!({"key": "x"}),
            404,
            "notFound",
        ),
        (Method::POST, "/jobs/j9/undo", json!(null), 404, "notFound"),
        (
            Method::POST,
            "/asks/j9-q1",
            json!({"answer": "no"}),
            409,
            "notNow",
        ),
        (
            Method::POST,
            "/jobs/j9/checkpoints/1",
            json!(null),
            404,
            "notFound",
        ),
    ];
    for (method, path, body, status, code) in fails {
        let (got, error) = server.call(method, path, body).await;
        assert_eq!((got, &error["code"]), (status, &json!(code)), "{path}");
    }
    let long = Body::from(vec![b' '; LARGEST_BODY + 1]);
    let answer = server.raw(Method::POST, "/api/dev/projects", long).await;
    assert_eq!(answer.status(), StatusCode::PAYLOAD_TOO_LARGE);
    let (_, keys) = server.call(Method::GET, "/keys", Value::Null).await;
    assert_eq!(keys, json!([{"maker": "claude", "saved": false}]));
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

#[tokio::test]
async fn a_file_that_somebody_else_changes_is_told() {
    let server = server();
    let project = server.all.path().join("dự án");
    fs::create_dir(&project).unwrap();
    fs::write(project.join(".gitignore"), "node_modules\n").unwrap();
    let path = json!({ "path": project.to_str().unwrap() });
    server.call(Method::POST, "/projects", path).await;
    fs::create_dir(project.join("node_modules")).unwrap();
    fs::write(project.join("node_modules/x.js"), "x").unwrap();
    fs::write(project.join("mới.txt"), "x").unwrap();
    let stop = server.app.stop.subscribe();
    let mut line = Box::pin(server.app.events.listen(0, stop));
    let mut heard = String::new();
    while !heard.contains("mới.txt") {
        let piece = tokio::time::timeout(std::time::Duration::from_secs(20), line.next());
        let piece = piece.await.unwrap().unwrap().unwrap();
        heard.push_str(std::str::from_utf8(&piece).unwrap());
    }
    assert!(heard.contains(r#""kind":"disk","project":"p1""#));
    assert!(!heard.contains("node_modules"));
}

/// Fake secrets in everything that a page can send, and an error in the server for each: none of them is in the log.
#[tokio::test]
async fn what_goes_wrong_is_logged_without_secrets() {
    let server = server();
    let secret = "key-of-this-run";
    let maker = "sk-ant-FAKEfake0123456789";
    let fail = |text: String| async move {
        Failure(ApiError::new(ErrorCode::Internal, text.clone()).with(text))
    };
    let app = server.app.clone();
    let router = Router::new()
        .route(
            "/{*rest}",
            any(async move |request: Request| {
                let (parts, body) = request.into_parts();
                let body = axum::body::to_bytes(body, 1 << 20).await.unwrap();
                fail(format!("{parts:?} {body:?}")).await
            }),
        )
        .layer(middleware::from_fn_with_state(app, careful));
    let request = Request::post(format!("/{maker}/{secret}?key={maker}&token={secret}"))
        .header("authorization", format!("Bearer {maker}"))
        .header("x-floor-six-token", secret)
        .body(Body::from(format!(
            "{{\"key\":\"{maker}\",\"a\":\"{secret}\"}}"
        )))
        .unwrap();
    let answer = router.oneshot(request).await.unwrap();
    assert_eq!(answer.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let read = || fs::read_to_string(server.app.log.file()).unwrap_or_default();
    for _ in 0..200 {
        if read().ends_with('\n') {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    let text = read();
    assert!(
        text.contains(" POST /") && text.contains("[hidden]"),
        "{text}"
    );
    assert!(
        !text.contains(secret) && !text.contains("FAKEfake"),
        "{text}"
    );
}

#[tokio::test]
async fn after_a_crash_only_the_folders_that_are_needed_stay() {
    use floor_core::{
        store::Told,
        wire::{NewJob, Trust},
    };
    use floor_repo::worktree::Start;
    let server = server();
    let project = server.all.path().join("p");
    fs::create_dir(&project).unwrap();
    fs::write(project.join("a.txt"), "a").unwrap();
    let done = std::process::Command::new("git")
        .args(["init", "-q"])
        .current_dir(&project)
        .status();
    assert!(done.unwrap().success());
    let store = server.app.store.as_ref().unwrap();
    let start = Start::now(&Root::new(&project).unwrap()).unwrap();
    for (n, state) in [JobState::Working, JobState::Accepted, JobState::Ready]
        .into_iter()
        .enumerate()
    {
        let wanted = NewJob {
            project: "p1".into(),
            text: "x".into(),
            budget: None,
            trust: Trust::AskAll,
            files: Vec::new(),
        };
        let mut job = store.new_job(&wanted, 1).unwrap();
        job.state = state;
        let told = Told {
            agent: None,
            at: 1,
            body: EventBody::Job { job: job.clone() },
        };
        store.tell(&job.id, &told).unwrap();
        assert_eq!(job.id, format!("j{}", n + 1));
        server.app.floors.make(&start, &job.id, "teo").unwrap();
    }
    server.app.floors.make(&start, "j9", "teo").unwrap();
    server.app.wake();
    server.app.clean_up();
    let left: Vec<_> = server
        .app
        .floors
        .list()
        .into_iter()
        .map(|floor| floor.job)
        .collect();
    assert_eq!(left, ["j1", "j3"]);
    let (_, jobs) = server.call(Method::GET, "/jobs", Value::Null).await;
    assert_eq!(
        (&jobs[0]["id"], &jobs[2]["state"]),
        (&json!("j3"), &json!("paused"))
    );
}

#[tokio::test]
async fn a_key_is_never_told_back() {
    let server = server();
    let key = "sk-ant-FAKEfake0123456789";
    let is_there = async || {
        let (_, keys) = server.call(Method::GET, "/keys", Value::Null).await;
        assert!(!keys.to_string().contains("FAKE"));
        keys[0]["saved"].as_bool().unwrap()
    };
    for wrong in [
        json!(key),
        json!({"key": [key]}),
        json!({"key": format!("{key} x")}),
    ] {
        let (status, error) = server.call(Method::PUT, "/keys/claude", wrong).await;
        assert_eq!(status, 400);
        assert!(!error.to_string().contains("FAKE"), "{error}");
    }
    assert!(!is_there().await);
    let body = json!({ "key": key });
    assert_eq!(server.call(Method::PUT, "/keys/claude", body).await.0, 204);
    assert!(is_there().await);
    // Not in any file.
    let grep = |dir: &Path| {
        let mut open = vec![dir.to_owned()];
        while let Some(dir) = open.pop() {
            for entry in fs::read_dir(dir).unwrap().flatten() {
                if entry.path().is_dir() {
                    open.push(entry.path());
                } else if let Ok(bytes) = fs::read(entry.path()) {
                    assert!(!String::from_utf8_lossy(&bytes).contains("FAKEfake"));
                }
            }
        }
    };
    grep(&server.all.path().join("data"));
    let gone = server
        .call(Method::DELETE, "/keys/claude", Value::Null)
        .await;
    assert_eq!(gone.0, 204);
    assert!(!is_there().await);
}

/// The whole way over the wire, with a script in the place of a model.
#[tokio::test(flavor = "multi_thread")]
async fn a_job_goes_from_a_sentence_into_the_project() {
    let mut script: Value =
        serde_json::from_str(include_str!("../../../floor-team/scripts/repair.json")).unwrap();
    script["wait"] = json!(0);
    let server = playing(Some(Fake::read(&script.to_string()).unwrap()));
    let copy = floor_team::practice::make(&server.all.path().join("data")).unwrap();
    let real = server.all.path().join("real");
    fs::create_dir(&real).unwrap();
    for (path, id) in [(&copy, "p1"), (&real, "p2")] {
        let body = json!({"path": path.to_str().unwrap()});
        let (_, opened) = server.call(Method::POST, "/projects", body).await;
        assert_eq!(opened["id"], id);
    }
    let job = |project| json!({"project": project, "text": "Repair it.", "budget": 0.5, "trust": "askSome", "files": []});
    let (status, error) = server.call(Method::POST, "/jobs", job("p2")).await;
    assert_eq!((status, &error["code"]), (403, &json!("notAllowed")));
    let key = server.call(Method::PUT, "/keys/claude", json!({"key": "x"}));
    assert_eq!(key.await.0, 403);
    let (status, made) = server.call(Method::POST, "/jobs", job("p1")).await;
    assert_eq!((status, &made["id"]), (200, &json!("j1")));

    let stop = server.app.stop.subscribe();
    let mut line = Box::pin(server.app.events.listen(0, stop));
    let mut heard = String::new();
    let mut hear = async |what: &str| {
        while !heard.contains(what) {
            let piece = tokio::time::timeout(std::time::Duration::from_secs(60), line.next());
            let piece = piece.await.unwrap().unwrap().unwrap();
            heard.push_str(std::str::from_utf8(&piece).unwrap());
        }
        heard.clone()
    };
    let text = hear(r#""state":"approval""#).await;
    let plan = text
        .lines()
        .filter_map(|line| line.strip_prefix("data: "))
        .map(|line| serde_json::from_str::<Value>(line).unwrap())
        .find(|event| event["body"]["kind"] == "plan")
        .unwrap()["body"]["plan"]
        .clone();
    // A limit for the day that is reached already: nobody goes on until it is higher.
    let limit = |usd: Value| server.call(Method::PUT, "/limit", json!({ "usd": usd }));
    for wrong in [json!(0), json!(-1), json!("5")] {
        assert_eq!(limit(wrong.clone()).await.0, 400, "{wrong}");
    }
    assert_eq!(limit(json!(1e-9)).await.0, 204);
    let (_, day) = server.call(Method::GET, "/limit", Value::Null).await;
    assert_eq!(day["usd"], json!(1e-9));
    assert!(day["spend"]["usd"].as_f64().unwrap() > 0.0);
    let body = json!({ "plan": plan });
    let (status, error) = server.call(Method::POST, "/jobs/j1/approve", body).await;
    assert_eq!((status, &error["code"]), (402, &json!("budget")));
    assert_eq!(limit(Value::Null).await.0, 204);
    let early = server.call(Method::POST, "/jobs/j1/accept", json!({"files": null}));
    assert_eq!(early.await.0, 409);
    let approve = server.call(Method::POST, "/jobs/j1/approve", json!({ "plan": plan }));
    assert_eq!(approve.await.0, 204);
    let text = hear(r#""state":"ready""#).await;
    for kind in [
        "step", "run", "output", "files", "review", "merge", "summary",
    ] {
        assert!(text.contains(&format!(r#""kind":"{kind}""#)), "{kind}");
    }
    let (_, diff) = server
        .call(Method::GET, "/jobs/j1/diff?agent=teo", Value::Null)
        .await;
    assert_eq!(diff["files"][0]["path"], "src/tax.js");
    let accept = server.call(Method::POST, "/jobs/j1/accept", json!({"files": null}));
    assert_eq!(accept.await.0, 204);
    let tax = || fs::read_to_string(copy.join("src/tax.js")).unwrap();
    assert!(tax().contains("Math.round"));
    assert_eq!(
        server
            .call(Method::POST, "/jobs/j1/undo", Value::Null)
            .await
            .0,
        204
    );
    assert!(tax().contains("Math.floor"));
}
