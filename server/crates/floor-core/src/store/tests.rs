use super::*;
use crate::wire::{Agent, Merge, Plan, Role, Run, Trust};
use std::{
    process::{Command, Stdio},
    thread,
    time::Instant,
};

fn wanted(text: &str) -> NewJob {
    NewJob {
        project: "p1".into(),
        text: text.into(),
        budget: Some(0.5),
        trust: Trust::AskSome,
        files: vec!["src/cà phê.js".into()],
    }
}

fn cost(usd: Option<f64>) -> Spend {
    Spend {
        input: 100,
        cached: 10,
        output: 5,
        usd,
    }
}

fn told(agent: Option<&str>, at: u64, body: EventBody) -> Told {
    Told {
        agent: agent.map(str::to_owned),
        at,
        body,
    }
}

fn step(n: u32, state: StepState) -> EventBody {
    EventBody::Step {
        step: Step {
            n,
            tool: "edit".into(),
            title: "src/cart.js".into(),
            state,
            detail: None,
        },
    }
}

fn agent(state: AgentState) -> EventBody {
    EventBody::Agent {
        agent: Agent {
            id: "teo".into(),
            name: "Tèo".into(),
            role: Role::Coder,
            model: "m".into(),
            state,
            part: None,
            doing: "src/cart.js".into(),
            waits_for: Vec::new(),
            spend: cost(None),
            skills: Vec::new(),
        },
    }
}

fn command(state: RunState) -> EventBody {
    EventBody::Run {
        run: Run {
            id: "c1".into(),
            command: "npm test".into(),
            cwd: "x".into(),
            state,
            code: None,
            test: true,
        },
    }
}

#[test]
fn a_job_is_there_after_opening_again() {
    let all = tempfile::tempdir().unwrap();
    let folder = all.path().join("dữ liệu");
    let first = {
        let store = Store::open(&folder).unwrap();
        assert!(store.is_mine());
        let job = store.new_job(&wanted("Sửa tổng tiền"), 1000).unwrap();
        assert_eq!(
            (job.id.as_str(), job.state.clone()),
            ("j1", JobState::Planning)
        );
        store
            .tell("j1", &told(Some("teo"), 1, step(1, StepState::Running)))
            .unwrap();
        store
            .tell("j1", &told(Some("teo"), 2, step(2, StepState::Running)))
            .unwrap();
        store
            .tell("j1", &told(Some("teo"), 3, step(1, StepState::Ok)))
            .unwrap();
        store.pay("j1", "teo", "m", &cost(Some(0.25)), 10).unwrap();
        let spend = store.pay("j1", "tun", "m", &cost(Some(0.5)), 20).unwrap();
        assert_eq!((spend.input, spend.usd), (200, Some(0.75)));
        let mut ready = store.job("j1").unwrap();
        ready.state = JobState::Ready;
        let body = EventBody::Job { job: ready };
        store.tell("j1", &told(None, 4, body)).unwrap();
        store.new_job(&wanted("Another"), 2000).unwrap();
        store.job("j1").unwrap()
    };
    let store = Store::open(&folder).unwrap();
    assert_eq!(store.job("j1").unwrap(), first);
    assert_eq!(
        (first.state, first.spend.usd),
        (JobState::Ready, Some(0.75))
    );
    let ids: Vec<String> = store
        .jobs()
        .unwrap()
        .into_iter()
        .map(|job| job.id)
        .collect();
    assert_eq!(ids, ["j2", "j1"]);
    assert_eq!(store.files("j1").unwrap(), ["src/cà phê.js"]);
    let steps = store.steps("j1", "teo").unwrap();
    assert_eq!(steps.iter().map(|step| step.n).collect::<Vec<_>>(), [1, 2]);
    assert_eq!(steps[0].state, StepState::Ok);
    let events = store.events("j1").unwrap();
    assert_eq!(events.len(), 5);
    assert!(matches!(&events[0].body, EventBody::Job { job } if job.text == "Sửa tổng tiền"));
    assert_eq!(events[3], told(Some("teo"), 3, step(1, StepState::Ok)));
    assert_eq!(store.spent_by("j1", "tun").unwrap().usd, Some(0.5));
    assert_eq!(store.spent_since(15).unwrap().input, 100);
    assert_eq!(store.spent_since(99).unwrap().usd, Some(0.0));
    // One price that is not known, and nobody guesses the sum.
    assert_eq!(
        store.pay("j1", "teo", "new", &cost(None), 30).unwrap().usd,
        None
    );
    for id in ["j9", "9", "j", "j01", "j+1", "j-1", ""] {
        assert_eq!(store.job(id).unwrap_err().code, ErrorCode::NotFound, "{id}");
        let body = step(1, StepState::Ok);
        assert_eq!(
            store.tell(id, &told(None, 1, body)).unwrap_err().code,
            ErrorCode::NotFound
        );
        assert_eq!(
            store.pay(id, "a", "m", &cost(None), 1).unwrap_err().code,
            ErrorCode::NotFound
        );
    }
}

#[test]
fn a_second_server_only_looks() {
    let all = tempfile::tempdir().unwrap();
    let first = Store::open(all.path()).unwrap();
    first.new_job(&wanted("x"), 1).unwrap();
    let second = Store::open(all.path()).unwrap();
    assert!(!second.is_mine());
    assert_eq!(second.jobs().unwrap().len(), 1);
    assert_eq!(
        second.new_job(&wanted("y"), 1).unwrap_err().code,
        ErrorCode::NotNow
    );
    assert!(second.wake(5).unwrap().is_empty());
    assert_eq!(first.job("j1").unwrap().state, JobState::Planning);
    drop((first, second));
    assert!(Store::open(all.path()).unwrap().is_mine());
}

#[test]
fn a_lock_that_is_free_in_a_moment_is_waited_for() {
    let all = tempfile::tempdir().unwrap();
    let first = Store::open(all.path()).unwrap();
    let ends = std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(300));
        drop(first);
    });
    assert!(Store::open(all.path()).unwrap().is_mine());
    ends.join().unwrap();
}

#[test]
fn what_was_going_on_waits_after_a_start() {
    let all = tempfile::tempdir().unwrap();
    let store = Store::open(all.path()).unwrap();
    store.new_job(&wanted("busy"), 1).unwrap();
    let mut done = store.new_job(&wanted("done"), 1).unwrap();
    done.state = JobState::Accepted;
    store
        .tell("j2", &told(None, 2, EventBody::Job { job: done }))
        .unwrap();
    let merge = EventBody::Merge {
        merge: Merge {
            part: "a".into(),
            state: MergeState::Running,
            conflicts: Vec::new(),
        },
    };
    let plan = EventBody::Plan {
        plan: Plan {
            version: 1,
            why: "x".into(),
            parts: Vec::new(),
        },
    };
    for (who, body) in [
        (None, plan),
        (Some("teo"), agent(AgentState::Working)),
        (Some("teo"), step(1, StepState::Ok)),
        (Some("teo"), step(2, StepState::Running)),
        (Some("teo"), command(RunState::Running)),
        (None, merge),
    ] {
        store.tell("j1", &told(who, 2, body)).unwrap();
    }
    let woken = store.wake(9).unwrap();
    assert_eq!(woken.len(), 1);
    assert_eq!(store.job("j1").unwrap().state, JobState::Paused);
    assert_eq!(store.job("j2").unwrap().state, JobState::Accepted);
    let events = store.events("j1").unwrap();
    let after = &events[7..];
    assert_eq!(after.len(), 5, "{after:?}");
    assert_eq!(after[0], told(Some("teo"), 9, agent(AgentState::Paused)));
    assert_eq!(after[1], told(Some("teo"), 9, step(2, StepState::Failed)));
    assert_eq!(after[2], told(Some("teo"), 9, command(RunState::Stopped)));
    assert!(matches!(after[3].body, EventBody::Trouble { .. }));
    assert!(matches!(&after[4].body, EventBody::Job { job } if job.state == JobState::Paused));
    assert_eq!(
        store.steps("j1", "teo").unwrap()[1].state,
        StepState::Failed
    );
    // Once is enough.
    assert!(store.wake(10).unwrap().is_empty());
    assert_eq!(store.events("j1").unwrap().len(), events.len());
}

#[test]
fn endless_printing_does_not_fill_the_disk() {
    let all = tempfile::tempdir().unwrap();
    let store = Store::open(all.path()).unwrap();
    store.new_job(&wanted("x"), 1).unwrap();
    let text = "x".repeat(1024 * 1024);
    for _ in 0..40 {
        let (run, text) = ("c1".into(), text.clone());
        store
            .tell("j1", &told(None, 1, EventBody::Output { run, text }))
            .unwrap();
    }
    assert_eq!(
        store.events("j1").unwrap().len(),
        1 + MOST_PRINTED / text.len()
    );
}

/// A database of version 1 with something in it goes up two versions, a step that fails changes nothing, and one from the future is left alone.
#[test]
fn an_older_structure_is_brought_up() {
    let all = tempfile::tempdir().unwrap();
    let file = all.path().join(FILE);
    let job = Store::open(all.path())
        .unwrap()
        .new_job(&wanted("old"), 1)
        .unwrap();
    let mut line = Connection::open(&file).unwrap();
    let one = tables::STEPS.len();
    let more = [
        "ALTER TABLE jobs ADD COLUMN stars INTEGER NOT NULL DEFAULT 3",
        "UPDATE jobs SET stars = stars + 1",
    ];
    let steps = [tables::STEPS, &more].concat();
    let bad = [
        &steps[..=one],
        &["UPDATE jobs SET stars = 9; UPDATE nothing SET x = 1"],
    ]
    .concat();
    let ask = |line: &Connection, what: &str| line.query_row(what, [], |row| row.get::<_, i64>(0));
    assert!(tables::raise(&mut line, &file, &bad).is_err());
    assert_eq!(ask(&line, "PRAGMA user_version").unwrap(), one as i64 + 1);
    assert_eq!(ask(&line, "SELECT stars FROM jobs").unwrap(), 3);
    tables::raise(&mut line, &file, &steps).unwrap();
    assert_eq!(ask(&line, "SELECT stars FROM jobs").unwrap(), 4);
    // As it was before the first step.
    let copy = Connection::open(all.path().join(format!("{FILE}.v{one}"))).unwrap();
    assert_eq!(ask(&copy, "PRAGMA user_version").unwrap(), one as i64);
    assert_eq!(ask(&copy, "SELECT count(*) FROM jobs").unwrap(), 1);
    assert!(ask(&copy, "SELECT stars FROM jobs").is_err());
    drop((line, copy));
    let error = Store::open(all.path()).map(drop).unwrap_err();
    assert!(error.message.contains("newer"), "{error}");
    let line = Connection::open(&file).unwrap();
    line.pragma_update(None, "user_version", one).unwrap();
    drop(line);
    assert_eq!(Store::open(all.path()).unwrap().job("j1").unwrap(), job);
}

#[test]
fn a_file_that_is_no_database_is_left_alone() {
    let all = tempfile::tempdir().unwrap();
    let text = "this is my diary, not a database, and it is quite long. ".repeat(100);
    fs::write(all.path().join(FILE), &text).unwrap();
    assert!(Store::open(all.path()).is_err());
    assert_eq!(fs::read_to_string(all.path().join(FILE)).unwrap(), text);
}

/// Not a test of its own: the program that the next one kills. It says what it has written only after it was written.
#[test]
fn works_until_it_is_killed() {
    let Some(folder) = std::env::var_os("FLOOR_SIX_TEST_STORE") else {
        return;
    };
    let folder = Path::new(&folder);
    let store = Store::open(folder).unwrap();
    store.wake(1).unwrap();
    let id = store.new_job(&wanted("killed"), 1).unwrap().id;
    let mut about = store.job(&id).unwrap();
    about.state = JobState::Working;
    store
        .tell(&id, &told(None, 1, EventBody::Job { job: about }))
        .unwrap();
    for n in 1..=u32::MAX {
        store
            .tell(&id, &told(Some("teo"), 1, step(n, StepState::Running)))
            .unwrap();
        store.pay(&id, "teo", "m", &cost(Some(0.5)), 1).unwrap();
        store
            .tell(&id, &told(Some("teo"), 1, step(n, StepState::Ok)))
            .unwrap();
        fs::write(folder.join("said"), format!("{id} {n}")).unwrap();
    }
}

#[test]
fn killed_halfway_it_opens_with_the_right_state() {
    let all = tempfile::tempdir().unwrap();
    let said = all.path().join("said");
    for round in 1..=4_u64 {
        let _ = fs::remove_file(&said);
        let mut other = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "store::tests::works_until_it_is_killed"])
            .env("FLOOR_SIX_TEST_STORE", all.path())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let start = Instant::now();
        while !said.exists() && start.elapsed() < Duration::from_secs(30) {
            thread::sleep(Duration::from_millis(5));
        }
        thread::sleep(Duration::from_millis(150 * round + 37));
        other.kill().unwrap();
        other.wait().unwrap();

        let store = Store::open(all.path()).unwrap();
        assert!(store.is_mine());
        let whole: String = store
            .line()
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .unwrap();
        assert_eq!(whole, "ok");
        let id = format!("j{round}");
        let events = store.events(&id).unwrap();
        let steps = store.steps(&id, "teo").unwrap();
        // What was said to be written is there.
        let text = fs::read_to_string(&said).unwrap();
        if let Some((job, n)) = text.split_once(' ') {
            assert_eq!(job, id);
            assert!(steps.len() >= n.parse::<usize>().unwrap());
        }
        // The steps are what the events say, and so is the job.
        let mut played: HashMap<u32, Step> = HashMap::new();
        for told in &events {
            if let EventBody::Step { step } = &told.body {
                played.insert(step.n, step.clone());
            }
        }
        assert_eq!(played.len(), steps.len());
        assert!(steps.iter().all(|step| played[&step.n] == *step));
        let done = steps
            .iter()
            .filter(|step| step.state == StepState::Ok)
            .count() as f64;
        let usd = store.job(&id).unwrap().spend.usd.unwrap();
        assert!(usd == done * 0.5 || usd == (done + 1.0) * 0.5);
        assert_eq!(store.job(&id).unwrap().state, JobState::Working);
        assert_eq!(store.wake(9).unwrap()[0].id, id);
        assert!(
            store
                .jobs()
                .unwrap()
                .iter()
                .all(|job| job.state == JobState::Paused)
        );
        assert!(
            store
                .steps(&id, "teo")
                .unwrap()
                .iter()
                .all(|step| step.state != StepState::Running)
        );
    }
}
