use super::*;
use axum::{
    body::to_bytes,
    http::{Method, StatusCode},
    routing::any,
};
use floor_repo::root::Root;
use futures_util::StreamExt;
use serde_json::{Value, json};
use std::{fs, path::Path};
use tempfile::TempDir;
use tower::ServiceExt;

/// Takes whole practice copies and refuses the rest.
struct NoBin;
impl Bin for NoBin {
    fn throw(&self, path: &Path) -> Result<(), String> {
        if path.parent().is_some_and(|up| up.ends_with("practice")) {
            return fs::remove_dir_all(path).map_err(|error| error.to_string());
        }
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
    server_with(fake, None)
}

fn server_with(fake: Option<Fake>, drawer: Option<Drawer>) -> Server {
    let all = tempfile::tempdir().unwrap();
    let page = all.path().join("page");
    fs::create_dir_all(page.join("learn")).unwrap();
    fs::create_dir_all(page.join("assets")).unwrap();
    fs::write(page.join("index.html"), "home").unwrap();
    fs::write(page.join("learn/index.html"), "learn").unwrap();
    fs::write(page.join("404.html"), "not here").unwrap();
    fs::write(page.join("assets/a.js"), "1").unwrap();
    fs::write(all.path().join("secret.txt"), "secret").unwrap();
    open(all, fake, drawer)
}

fn open(all: TempDir, fake: Option<Fake>, drawer: Option<Drawer>) -> Server {
    let page = all.path().join("page");
    let guard = Guard::new(4777, "key".into());
    let page = Some(Page::Folder(Root::new(&page).unwrap()));
    let data = all.path().join("data");
    let log = Arc::new(Log::new(&data));
    log.hide("key-of-this-run");
    let app = App::new(guard, "run".into(), page, &data, Box::new(NoBin), log, fake);
    let app = match drawer {
        Some(drawer) => app.with_safe(Box::new(drawer)),
        None => app,
    };
    let app = Arc::new(app);
    app.wake();
    Server {
        router: router(app.clone()),
        app,
        all,
    }
}

impl Server {
    /// The next start, with the same folder.
    fn again(self, drawer: Option<Drawer>) -> Self {
        let Self { app, router, all } = self;
        drop((app, router));
        open(all, None, drawer)
    }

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
        (Method::PUT, "/makers/claude", json!({}), 400, "badRequest"),
        (
            Method::PUT,
            "/makers/other",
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
    let (_, makers) = server.call(Method::GET, "/makers", Value::Null).await;
    let nobody = json!({"safe": null, "script": false, "claude": "none", "own": null});
    assert_eq!(makers, nobody);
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
    let live = "/api/dev/projects/p1/search/live?regex=1&q=";
    let answer = server
        .raw(Method::GET, &format!("{live}ha."), Body::empty())
        .await;
    assert_eq!(
        answer.headers()[header::CONTENT_TYPE],
        "application/x-ndjson"
    );
    let lines = to_bytes(answer.into_body(), 1 << 24).await.unwrap();
    let parts: Vec<Value> = lines
        .split(|one| *one == b'\n')
        .filter(|line| !line.is_empty())
        .map(|line| serde_json::from_slice(line).unwrap())
        .collect();
    // A slow computer says in between that there is nothing new yet.
    let found = parts
        .iter()
        .flat_map(|part| part["hits"].as_array().unwrap());
    assert_eq!(
        found.collect::<Vec<_>>(),
        hits["hits"].as_array().unwrap().iter().collect::<Vec<_>>()
    );
    let last = json!({"hits": [], "done": true, "cut": false});
    assert_eq!(parts.last(), Some(&last));
    let wrong = format!("{live}(");
    let wrong = server.raw(Method::GET, &wrong, Body::empty()).await;
    assert_eq!(wrong.status(), 400);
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

/// Like the place of the system, but in memory. A clone opens the same one.
#[derive(Default, Clone)]
struct Drawer(Arc<Mutex<std::collections::BTreeMap<String, String>>>);
impl Safe for Drawer {
    fn name(&self) -> Option<&str> {
        Some("Drawer")
    }
    fn read(&self, what: &str) -> floor_core::problem::Result<Option<String>> {
        Ok(self.0.lock().unwrap().get(what).cloned())
    }
    fn write(&self, what: &str, key: &str) -> floor_core::problem::Result<()> {
        self.0.lock().unwrap().insert(what.into(), key.into());
        Ok(())
    }
    fn forget(&self, what: &str) -> floor_core::problem::Result<()> {
        self.0.lock().unwrap().remove(what);
        Ok(())
    }
}

#[tokio::test]
async fn a_key_is_never_told_back() {
    let server = server();
    let key = "sk-ant-FAKEfake0123456789";
    let place = async || {
        let (_, makers) = server.call(Method::GET, "/makers", Value::Null).await;
        assert!(!makers.to_string().contains("FAKE"));
        makers["claude"].as_str().unwrap().to_owned()
    };
    for wrong in [
        json!(key),
        json!({"key": [key], "keep": false}),
        json!({"key": key}),
        json!({"key": format!("{key} x"), "keep": false}),
        json!({"key": "", "keep": false}),
    ] {
        let (status, error) = server.call(Method::PUT, "/makers/claude", wrong).await;
        assert_eq!(status, 400);
        assert!(!error.to_string().contains("FAKE"), "{error}");
    }
    // There is no safe place here, so it says so instead of writing it somewhere else.
    let body = json!({"key": key, "keep": true});
    let refused = server.call(Method::PUT, "/makers/claude", body).await;
    assert_eq!((refused.0, place().await.as_str()), (403, "none"));
    let body = json!({"key": key, "keep": false});
    let (status, makers) = server.call(Method::PUT, "/makers/claude", body).await;
    assert_eq!(status, 200);
    assert!(!makers.to_string().contains("FAKE"));
    assert_eq!(place().await, "memory");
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
        .call(Method::DELETE, "/makers/claude", Value::Null)
        .await;
    assert_eq!(gone.0, 200);
    assert_eq!(place().await, "none");
}

/// Answers as an address of the person would, and counts who asks with which key.
async fn somewhere() -> (String, Arc<Mutex<Vec<String>>>) {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let ears = heard.clone();
    let answers = Router::new()
        .route("/v1/models", get(async || r#"{"data":[{"id":"glm-5.3"},{"id":"small"}]}"#))
        .route(
            "/v1/chat/completions",
            post(async |body: String| {
                let body: Value = serde_json::from_str(&body).unwrap();
                let delta = if body["model"] == "glm-5.3" {
                    json!({"tool_calls": [{"id": "c1", "function": {"name": "ring", "arguments": "{\"times\":1}"}}]})
                } else {
                    json!({"content": "Ding."})
                };
                let last = json!({"choices": [{"delta": delta, "finish_reason": "stop"}], "usage": {"prompt_tokens": 1000, "completion_tokens": 100}});
                format!("data: {last}\n\ndata: [DONE]\n\n")
            }),
        )
        .layer(middleware::from_fn(move |request: Request, next: Next| {
            let key = request.headers().get(header::AUTHORIZATION);
            let key = key.map_or("", |key| key.to_str().unwrap()).to_owned();
            ears.lock().unwrap().push(key);
            next.run(request)
        }));
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", 0))
        .await
        .unwrap();
    let address = format!("http://{}/v1", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, answers).await });
    (address, heard)
}

#[tokio::test]
async fn an_address_of_the_person_is_connected_tried_and_kept() {
    let drawer = Drawer::default();
    let mut server = server_with(None, Some(drawer.clone()));
    let (address, heard) = somewhere().await;
    let key = "FAKEfake0123456789";
    let look = json!({"address": format!("{address}/chat/completions"), "key": key});
    let (_, found) = server.call(Method::POST, "/makers/own/models", look).await;
    assert_eq!(found[0], json!({"name": "glm-5.3", "price": null}));
    assert_eq!(heard.lock().unwrap().as_slice(), [format!("Bearer {key}")]);

    let price = json!({"input": 1.0, "output": 5.0, "cached": 0.1});
    let own = |address: &str, key: Value, keep: bool| json!({"address": address, "key": key, "keep": keep, "models": [{"name": "glm-5.3", "price": price}, {"name": "small", "price": null}]});
    for wrong in [
        own("http://example.com/v1", json!(key), false),
        own(&address, json!("a b"), false),
        // Nobody gave one for this address yet.
        own(&address, Value::Null, false),
        json!({"address": address, "key": key, "keep": false, "models": []}),
        json!({"address": address, "key": key, "keep": false, "models": [{"name": "x", "price": {"input": -1.0, "output": 0.0, "cached": 0.0}}]}),
    ] {
        let (status, error) = server.call(Method::PUT, "/makers/own", wrong).await;
        assert_ne!(status, 200);
        assert!(!error.to_string().contains("FAKE"), "{error}");
    }
    let wanted = own(&address, json!(key), true);
    let (status, makers) = server.call(Method::PUT, "/makers/own", wanted).await;
    assert_eq!(status, 200, "{makers}");
    assert_eq!(makers["own"]["key"], "safe");
    assert!(!makers.to_string().contains("FAKE"));

    // Its models are the ones to choose from now, with the price of the person.
    let (_, crew) = server.call(Method::GET, "/crew", Value::Null).await;
    assert_eq!(
        crew["models"][0],
        json!({"name": "glm-5.3", "maker": "own", "price": price})
    );
    assert_eq!(crew["models"].as_array().unwrap().len(), 2);
    assert_eq!(crew["mates"][0]["model"], "glm-5.3");

    let attempt = async |server: &Server, model: &str| {
        let body = json!({"model": model});
        server.call(Method::POST, "/makers/try", body).await
    };
    let (_, tried) = attempt(&server, "glm-5.3").await;
    assert_eq!(
        (&tried["tools"], &tried["spend"]["usd"]),
        (&json!(true), &json!(0.0015))
    );
    let (_, tried) = attempt(&server, "small").await;
    assert_eq!(
        (&tried["tools"], &tried["spend"]["usd"]),
        (&json!(false), &Value::Null)
    );
    assert_eq!(attempt(&server, "claude-opus-5-6").await.0, 502);

    // The same key goes on at the same address, and never to another one.
    let same = own(&address, Value::Null, true);
    assert_eq!(server.call(Method::PUT, "/makers/own", same).await.0, 200);
    let other = own("https://example.com/v1", Value::Null, true);
    assert_eq!(server.call(Method::PUT, "/makers/own", other).await.0, 502);

    // After a start everything is as it was, and the file has no key in it.
    let kept = fs::read_to_string(server.all.path().join("data/own.json")).unwrap();
    assert!(kept.contains("glm-5.3") && !kept.contains("FAKE"));
    server = server.again(Some(drawer.clone()));
    let (_, makers) = server.call(Method::GET, "/makers", Value::Null).await;
    assert_eq!(
        (&makers["own"]["ready"], &makers["own"]["key"]),
        (&json!(true), &json!("safe"))
    );
    assert_eq!(attempt(&server, "glm-5.3").await.0, 200);

    // Without the key it says that something is missing.
    server = server.again(None);
    let (_, makers) = server.call(Method::GET, "/makers", Value::Null).await;
    assert_eq!(makers["own"]["ready"], false);
    assert_eq!(attempt(&server, "glm-5.3").await.0, 502);

    server = server.again(Some(drawer.clone()));
    let (_, makers) = server
        .call(Method::DELETE, "/makers/own", Value::Null)
        .await;
    assert_eq!(makers["own"], Value::Null);
    assert!(drawer.0.lock().unwrap().is_empty());
    assert!(!server.all.path().join("data/own.json").exists());
}

#[tokio::test]
async fn a_practice_copy_can_be_opened_from_the_page() {
    let server = server();
    let (status, project) = server.call(Method::POST, "/practice", Value::Null).await;
    assert_eq!(status, 200, "{project}");
    assert!(project["git"].is_object());
    let (_, all) = server.call(Method::GET, "/projects", Value::Null).await;
    assert_eq!(all[0]["id"], project["id"]);

    let copies = |method| server.call(method, "/practice", Value::Null);
    let none = json!({"count": 0});
    // The one that was open last is not an old one.
    assert_eq!(copies(Method::GET).await, (200, none.clone()));
    let (_, second) = copies(Method::POST).await;
    let (_, third) = copies(Method::POST).await;
    assert_eq!(copies(Method::GET).await.1, json!({"count": 2}));
    // Somebody waits for the plan of a job in the second.
    let store = server.app.store.as_ref().unwrap();
    let job = json!({"project": second["id"], "text": "Fix the tax", "budget": null, "trust": "askAll", "files": []});
    store
        .new_job(&serde_json::from_value(job).unwrap(), 1)
        .unwrap();
    assert_eq!(copies(Method::GET).await.1, json!({"count": 1}));
    #[cfg(windows)]
    {
        // As a virus scanner does it: for a moment nobody can take this file away.
        use std::os::windows::fs::OpenOptionsExt;
        let file = std::path::Path::new(project["path"].as_str().unwrap()).join("package.json");
        let held = fs::OpenOptions::new().read(true).share_mode(1).open(file);
        let held = held.unwrap();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(300));
            drop(held);
        });
    }
    assert_eq!(copies(Method::DELETE).await, (200, none));
    let there = |project: &Value| std::path::Path::new(project["path"].as_str().unwrap()).exists();
    assert_eq!([&project, &second, &third].map(there), [false, true, true]);
}

/// The whole way over the wire, with a script in the place of a model.
#[tokio::test(flavor = "multi_thread")]
async fn what_a_person_decides_for_a_project_is_kept() {
    let server = server();
    server.call(Method::POST, "/practice", Value::Null).await;
    let rules = "/projects/p1/rules";
    let (_, now) = server.call(Method::GET, rules, Value::Null).await;
    assert_eq!((&now["test"], &now["run"]), (&Value::Null, &json!([])));
    let found = now["found"].clone();
    let put = |body: Value| server.call(Method::PUT, rules, body);
    let body = json!({"test": "node --test", "run": [" npm run lint ", "", "npm run lint"], "ask": [], "never": ["npm publish"], "show": []});
    assert_eq!(put(body.clone()).await.0, 204);
    let (_, now) = server.call(Method::GET, rules, Value::Null).await;
    assert_eq!(
        now,
        json!({"test": "node --test", "found": found, "run": ["npm run lint"], "ask": [], "never": ["npm publish"], "show": []})
    );
    let (_, all) = server.call(Method::GET, "/projects", Value::Null).await;
    assert_eq!(all[0]["test"], "node --test");
    // A wrong one changes nothing.
    let mut wrong = body;
    wrong["show"] = json!(["../../.env"]);
    assert_eq!(put(wrong).await.0, 403);
    let (_, now) = server.call(Method::GET, rules, Value::Null).await;
    assert_eq!(now["show"], json!([]));
    let nowhere = server.call(Method::GET, "/projects/p9/rules", Value::Null);
    assert_eq!(nowhere.await.0, 404);

    let pace = |body: Value| server.call(Method::PUT, "/pace", body);
    assert_eq!(pace(json!({"agents": 0, "jobs": 1})).await.0, 400);
    assert_eq!(pace(json!({"agents": 1, "jobs": 2})).await.0, 204);
    let (_, now) = server.call(Method::GET, "/pace", Value::Null).await;
    assert_eq!(now, json!({"agents": 1, "jobs": 2}));
    let (_, home) = server.call(Method::GET, "/home", Value::Null).await;
    assert!(home["path"].as_str().is_some_and(|path| !path.is_empty()));
}

#[tokio::test]
async fn a_few_lines_are_changed_by_one_question() {
    let script = json!({"price": 3, "turns": {"change": [
        {"calls": [{"tool": "replace", "input": {"lines": "export const RATE = 0.08;\r\n"}}]}
    ]}});
    let server = playing(Some(Fake::read(&script.to_string()).unwrap()));
    let copy = floor_team::practice::make(&server.all.path().join("data")).unwrap();
    let real = server.all.path().join("real");
    fs::create_dir(&real).unwrap();
    fs::write(real.join("a.js"), "x").unwrap();
    for path in [&copy, &real] {
        let body = json!({"path": path.to_str().unwrap()});
        server.call(Method::POST, "/projects", body).await;
    }
    let ask = |path: &str, to: u32| json!({"path": path, "text": "a\nb\n", "from": 1, "to": to, "wish": "8 percent"});
    let (status, got) = server
        .call(Method::POST, "/projects/p1/change", ask("src/tax.js", 1))
        .await;
    assert_eq!(
        (status, &got["text"]),
        (200, &json!("export const RATE = 0.08;"))
    );
    // Every question begins at the top of the script, and all of them count for the day.
    let first = got["spend"]["usd"].as_f64().unwrap();
    server
        .call(Method::POST, "/projects/p1/change", ask("src/tax.js", 1))
        .await;
    let (_, day) = server.call(Method::GET, "/limit", Value::Null).await;
    assert!(first > 0.0 && day["spend"]["usd"].as_f64().unwrap() > first * 1.5);
    let refused = async |project: &str, body: Value| {
        let at = format!("/projects/{project}/change");
        server.call(Method::POST, &at, body).await.1["code"].clone()
    };
    assert_eq!(refused("p2", ask("a.js", 1)).await, "notAllowed");
    assert_eq!(refused("p1", ask("src/tax.js", 7)).await, "badRequest");
    server
        .call(Method::PUT, "/limit", json!({"usd": 1e-9}))
        .await;
    assert_eq!(refused("p1", ask("src/tax.js", 1)).await, "budget");
}

#[tokio::test]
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
    let key = server.call(
        Method::PUT,
        "/makers/claude",
        json!({"key": "x", "keep": false}),
    );
    assert_eq!(key.await.0, 403);
    let (status, made) = server.call(Method::POST, "/jobs", job("p1")).await;
    assert_eq!((status, &made["id"]), (200, &json!("j1")));

    let stop = server.app.stop.subscribe();
    let mut line = Box::pin(server.app.events.listen(0, stop));
    let mut heard = String::new();
    let mut hear = async |what: &str| {
        // For all of it: the line says something every few seconds, also when there is no news.
        let end = tokio::time::Instant::now() + std::time::Duration::from_secs(60);
        while !heard.contains(what) {
            let piece = tokio::time::timeout_at(end, line.next()).await;
            let piece = piece.expect(what).unwrap().unwrap();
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
    // The page offers a commit only when it hears that there is something to commit.
    hear(r#""dirty":5"#).await;
    assert_eq!(
        server
            .call(Method::POST, "/jobs/j1/undo", Value::Null)
            .await
            .0,
        204
    );
    assert!(tax().contains("Math.floor"));
}

#[tokio::test]
async fn a_folder_is_chosen_and_gets_its_git() {
    let server = server();
    let place = tempfile::tempdir().unwrap();
    std::fs::create_dir(place.path().join("shop")).unwrap();
    let path = place.path().to_string_lossy().replace('\\', "/");
    let (status, found) = server
        .call(Method::GET, &format!("/folders?path={path}"), Value::Null)
        .await;
    assert_eq!(status, 200, "{found}");
    assert_eq!(found["folders"][0]["git"], false);
    let shop = json!({ "path": found["folders"][0]["path"] });
    let (_, project) = server.call(Method::POST, "/projects", shop).await;
    assert_eq!(project["git"], Value::Null);
    assert_eq!(project["team"], false);
    let (_, copy) = server.call(Method::POST, "/practice", Value::Null).await;
    assert_eq!(copy["team"], true);
    let init = format!("/projects/{}/git/init", project["id"].as_str().unwrap());
    let (status, now) = server.call(Method::POST, &init, Value::Null).await;
    assert_eq!((status, &now["branch"]), (200, &json!("main")), "{now}");
    let (status, again) = server.call(Method::POST, &init, Value::Null).await;
    assert_eq!((status, &again["code"]), (409, &json!("exists")));
    // Only over https.
    let wanted = json!({ "address": "file:///x/y", "into": path });
    let (status, _) = server.call(Method::POST, "/projects/copy", wanted).await;
    assert_eq!(status, 400);
}

#[tokio::test]
async fn a_language_server_waits_for_a_yes() {
    let server = server();
    let (_, project) = server.call(Method::POST, "/practice", Value::Null).await;
    let at = format!("/projects/{}/code", project["id"].as_str().unwrap());
    let (status, help) = server.call(Method::GET, &at, Value::Null).await;
    assert_eq!((status, &help["on"]), (200, &json!(false)));
    let check = format!("{at}/check");
    let asked = || {
        server.call(
            Method::POST,
            &check,
            json!({"path": "README.md", "text": ""}),
        )
    };
    assert_eq!(asked().await.0, 403);
    let places = json!({"path": "src/tax.js", "text": "", "line": 1, "column": 1, "wish": "uses"});
    let (status, _) = server
        .call(Method::POST, &format!("{at}/places"), places)
        .await;
    assert_eq!(status, 403);
    let turned = server.call(Method::PUT, &at, json!({"on": true})).await.0;
    assert_eq!(turned, 204);
    // Allowed, but nobody speaks the language of this one.
    assert_eq!(asked().await.0, 404);
}

/// It spends money, so it stands behind the same door as everything else.
#[tokio::test]
async fn the_office_answers_only_our_own_page_and_no_script_asks_a_model() {
    let ask = async |server: &Server, token: &str| {
        let asked = Request::post("/api/floor-six")
            .header("host", "127.0.0.1:4777")
            .header("content-type", "application/json")
            .header(guard::TOKEN, token);
        let asked = asked.body(Body::from(r#"{"step":"models"}"#)).unwrap();
        let answer = server.router.clone().oneshot(asked).await.unwrap();
        answer.status().as_u16()
    };
    let real = server();
    assert_eq!(ask(&real, "wrong").await, 401);
    assert_eq!(ask(&real, "key").await, 200);
    let script = Fake::read(r#"{"turns":{}}"#).unwrap();
    assert_eq!(ask(&playing(Some(script)), "key").await, 403);
}

/// Throws everything away for good, and refuses what is named here.
struct Bucket(&'static str);
impl Bin for Bucket {
    fn throw(&self, path: &Path) -> Result<(), String> {
        if path.ends_with(self.0) {
            return Err("it is in use".into());
        }
        let gone = if path.is_dir() {
            fs::remove_dir_all(path)
        } else {
            fs::remove_file(path)
        };
        gone.map_err(|error| error.to_string())
    }
}

#[tokio::test]
async fn nothing_stays_behind_when_a_person_leaves() {
    use crate::leave::{is_free, leave};
    let drawer = Drawer::default();
    let server = server_with(None, Some(drawer.clone()));
    let data = server.app.data.clone();
    let model = json!({"name": "m", "price": null});
    let own =
        json!({"address": "http://127.0.0.1:9/v1", "key": "k1", "keep": true, "models": [model]});
    let (_, project) = server.call(Method::POST, "/practice", Value::Null).await;
    let id = project["id"].as_str().unwrap();
    let rules = format!("/projects/{id}/rules");
    let helped = format!("/projects/{id}/code");
    let (_, crew) = server.call(Method::GET, "/crew", Value::Null).await;
    let mates = json!({"mates": crew["mates"], "skills": crew["skills"]});
    for (path, body) in [
        ("/makers/claude", json!({"key": "k2", "keep": true})),
        ("/makers/own", own),
        ("/pace", json!({"agents": 2, "jobs": 1})),
        (helped.as_str(), json!({"on": true})),
        ("/limit", json!({"usd": 1.0})),
        ("/crew", mates),
        (
            rules.as_str(),
            json!({"run": [], "ask": ["npm install"], "never": [], "show": [], "test": null}),
        ),
    ] {
        let (status, answer) = server.call(Method::PUT, path, body).await;
        assert!(status < 300, "{path}: {status} {answer}");
    }
    server.app.log.error("test", "a line");
    assert_eq!(drawer.0.lock().unwrap().len(), 2);
    assert!(!is_free(&data));
    let Server { app, router, all } = server;
    drop((app, router));
    assert!(is_free(&data));
    // What sets up the lock takes that away itself.
    let _ = fs::remove_dir_all(data.join("sandbox"));

    let left = leave(&data, &drawer, &Bucket("logs"));
    assert_eq!(left.len(), 1, "{left:?}");
    assert!(drawer.0.lock().unwrap().is_empty());
    fs::write(data.join("mine.txt"), "not of 3AM").unwrap();
    // The Finder of a Mac leaves this wherever it was.
    fs::write(data.join(".DS_Store"), "").unwrap();
    let left = leave(&data, &drawer, &Bucket("nothing"));
    assert!(
        left.len() == 1 && left[0].contains("mine.txt") && data.join("mine.txt").is_file(),
        "{left:?}"
    );
    fs::remove_file(data.join("mine.txt")).unwrap();
    assert_eq!(
        leave(&data, &drawer, &Bucket("nothing")),
        Vec::<String>::new()
    );
    assert!(!data.exists() && all.path().join("secret.txt").is_file());
    // Nothing to do is fine as well.
    assert_eq!(
        leave(&data, &drawer, &Bucket("nothing")),
        Vec::<String>::new()
    );
}
