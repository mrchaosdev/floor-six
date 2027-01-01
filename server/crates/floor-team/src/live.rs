//! One job while it runs: who is at work, what may go on, what waits for the person. Everything that happens goes
//! through [`Live::tell`].

use crate::{
    agent::changed,
    budget::{Budget, fits},
    crew::{CLAUDE, Squad},
    pace::Paces,
    work::folder,
};
use floor_core::{
    problem::Result,
    store::{Store, Told},
    wire::{
        Agent, AgentState, ApiError, Ask, AskAnswer, ErrorCode, EventBody, Job, JobState, Note,
        NoteReply, OutsideTool, Plan, Role, Run, Spend, Step, Trust,
    },
};
use floor_model::{Count, Maker};
use floor_repo::{
    accept::made,
    root::Root,
    worktree::{Floor, Floors},
};
use floor_tools::{browser::Seen, mcp::Outside, policy::Policy, sandbox::Holder};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicBool, AtomicU32, Ordering},
    },
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::{runtime::Handle, sync::watch};

pub const LEAD: &str = "hai";
pub const CHECKER: &str = "bom";
pub const CODERS: &[(&str, &str)] = &[("teo", "Tèo"), ("tun", "Tủn"), ("ti", "Tí")];

/// How often somebody who waits looks up.
const LOOK: Duration = Duration::from_millis(40);

pub fn name_of(agent: &str) -> &str {
    match agent {
        LEAD => "Anh Hai",
        CHECKER => "Bờm",
        id => CODERS
            .iter()
            .find(|(one, _)| *one == id)
            .map_or(id, |(_, name)| name),
    }
}

pub fn lock<T>(it: &Mutex<T>) -> MutexGuard<'_, T> {
    it.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as u64)
}

/// The model of each role.
#[derive(Debug, Clone)]
pub struct Models {
    pub lead: String,
    pub coder: String,
    pub checker: String,
}

impl Models {
    #[cfg(test)]
    pub fn claude() -> Self {
        let [lead, coder] = ["claude-opus-5-6", "claude-sonnet-5-6"].map(str::to_owned);
        Self {
            lead,
            checker: coder.clone(),
            coder,
        }
    }

    pub fn of(&self, role: &Role) -> &str {
        match role {
            Role::Lead => &self.lead,
            Role::Checker => &self.checker,
            Role::Scout | Role::Coder => &self.coder,
        }
    }

    /// The ones that can be chosen: those of the maker, or the only one there is when a script plays the maker.
    pub fn all(&self) -> Vec<String> {
        if CLAUDE.contains(&self.lead.as_str()) {
            return CLAUDE.iter().map(|one| (*one).to_owned()).collect();
        }
        vec![self.lead.clone()]
    }
}

fn is_busy(state: &JobState) -> bool {
    matches!(
        state,
        JobState::Planning | JobState::Working | JobState::Merging
    )
}

/// Why somebody stops before the work is done.
#[derive(Debug, Clone)]
pub enum Halt {
    /// The person said so, or the program ends.
    Stopped,
    Failed(ApiError),
}

impl From<ApiError> for Halt {
    fn from(error: ApiError) -> Self {
        Self::Failed(error)
    }
}

pub type Going<T> = std::result::Result<T, Halt>;

struct Switch {
    stop: watch::Sender<bool>,
    pause: bool,
}

#[derive(Default)]
struct Switches {
    all: HashMap<String, Switch>,
    /// For the ones that come later.
    stop: bool,
    pause: bool,
}

impl Switches {
    fn of(&mut self, agent: &str) -> &mut Switch {
        let (stop, pause) = (self.stop, self.pause);
        self.all.entry(agent.to_owned()).or_insert_with(|| Switch {
            stop: watch::channel(stop).0,
            pause,
        })
    }
}

/// Numbers that go on after a restart, so that nothing gets the name of something older.
#[derive(Default)]
struct Counts {
    steps: Mutex<HashMap<String, u32>>,
    files: Mutex<HashMap<String, u32>>,
    runs: AtomicU32,
    asks: AtomicU32,
    shots: AtomicU32,
    notes: AtomicU32,
}

pub type Tell = Arc<dyn Fn(&str, Told) + Send + Sync>;

/// The files of an agent before one of its changes.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mark {
    pub n: u32,
    pub agent: String,
    pub title: String,
    /// The key of its floor.
    pub floor: String,
    pub tree: String,
}

/// Of one job, over all its agents.
#[derive(Default)]
struct Marks {
    all: Vec<Mark>,
    last: u32,
}

/// Pictures of pages, each with its number for a name.
pub const SHOTS: &str = "pictures";
const MARKS: &str = "checkpoints.json";
/// Agents that the person sent home. They stay there, also after a restart.
const HOME: &str = "home.json";

pub struct Live {
    pub id: String,
    pub project: Root,
    /// The command that runs its tests.
    pub test: Option<String>,
    pub floors: Arc<Floors>,
    pub data: PathBuf,
    pub maker: Arc<dyn Maker>,
    pub models: Models,
    pub policy: Policy,
    pub aliases: HashMap<String, String>,
    pub handle: Handle,
    pub sandbox: Arc<Holder>,
    /// Programs of the person that the team may use. They run from the first time somebody needs them to the end of the job.
    tools: Vec<OutsideTool>,
    outside: Mutex<Option<Arc<Vec<Outside>>>>,
    /// Who is in the team. It can change until the plan got its yes.
    crew: Mutex<Squad>,
    budget: Arc<Budget>,
    pub paces: Arc<Paces>,
    store: Arc<Store>,
    tell: Tell,
    job: Mutex<Job>,
    /// What the job goes on with after a rest.
    rest: Mutex<Option<JobState>>,
    plan: Mutex<Option<Plan>>,
    agents: Mutex<HashMap<String, Agent>>,
    switches: Mutex<Switches>,
    counts: Counts,
    /// Commands that the person allowed for the whole job.
    allowed: Mutex<HashSet<String>>,
    open: Mutex<HashMap<String, Option<AskAnswer>>>,
    /// Notes of the person that nobody has read yet, for the agents that can still do something about them.
    mail: Mutex<HashMap<String, Vec<Note>>>,
    /// Where an agent can be put back to.
    marks: Mutex<Marks>,
    /// Whoever changes the files of an agent, or needs them to stand still, holds this meanwhile.
    hands: Mutex<HashMap<String, Arc<Mutex<()>>>>,
    /// What an agent has to hear before it goes on.
    words: Mutex<HashMap<String, Vec<String>>>,
    /// The program ends. Nothing is told any more, so that the job can go on after the next start.
    leaving: AtomicBool,
}

/// What a job needs to begin, besides itself.
pub struct Setup {
    pub project: Root,
    pub test: Option<String>,
    pub floors: Arc<Floors>,
    pub data: PathBuf,
    pub maker: Arc<dyn Maker>,
    pub models: Models,
    pub crew: Squad,
    pub policy: Policy,
    pub aliases: HashMap<String, String>,
    pub handle: Handle,
    pub budget: Arc<Budget>,
    pub paces: Arc<Paces>,
    pub store: Arc<Store>,
    pub tell: Tell,
    pub sandbox: Arc<Holder>,
    pub tools: Vec<OutsideTool>,
}

impl Live {
    /// `past` is everything that happened in it up to now.
    pub fn new(job: Job, setup: Setup, past: &[Told]) -> Self {
        let counts = Counts::default();
        let mut agents = HashMap::new();
        let mut plan = None;
        let marks = fs::read(folder(&setup.data, &job.id).join(MARKS)).unwrap_or_default();
        let mut marks = Marks {
            // Without them there is no way back, and everything else goes on.
            all: serde_json::from_slice(&marks).unwrap_or_default(),
            last: 0,
        };
        let mut open: Vec<Note> = Vec::new();
        for told in past {
            let agent = told.agent.clone().unwrap_or_default();
            match &told.body {
                EventBody::Step { step } => {
                    let mut steps = lock(&counts.steps);
                    let last = steps.entry(agent).or_default();
                    *last = step.n.max(*last);
                }
                EventBody::Files { version, .. } => {
                    lock(&counts.files).insert(agent, *version);
                }
                EventBody::Run { run } if run.state == floor_core::wire::RunState::Running => {
                    counts.runs.fetch_add(1, Ordering::Relaxed);
                }
                EventBody::Shot { n, .. } => drop(counts.shots.fetch_max(*n, Ordering::Relaxed)),
                EventBody::Ask { .. } => drop(counts.asks.fetch_add(1, Ordering::Relaxed)),
                EventBody::Note { note } => {
                    open.retain(|one| one.id != note.id);
                    if note.reply.is_none() {
                        counts.notes.fetch_add(1, Ordering::Relaxed);
                        open.push(note.clone());
                    }
                }
                EventBody::Agent { agent } => {
                    agents.insert(agent.id.clone(), agent.clone());
                }
                EventBody::Checkpoint { n, .. } => marks.last = marks.last.max(*n),
                EventBody::Plan { plan: one } => plan = Some(one.clone()),
                _ => {}
            }
        }
        // Notes that nobody answered before the program ended.
        let mut mail: HashMap<String, Vec<Note>> = HashMap::new();
        for note in open {
            mail.entry(note.note.agent.clone()).or_default().push(note);
        }
        let home = fs::read(folder(&setup.data, &job.id).join(HOME)).unwrap_or_default();
        let home: Vec<String> = serde_json::from_slice(&home).unwrap_or_default();
        let mut switches = Switches::default();
        for agent in &home {
            switches.of(agent).stop.send_replace(true);
        }
        Self {
            id: job.id.clone(),
            project: setup.project,
            test: setup.test,
            floors: setup.floors,
            data: setup.data,
            maker: setup.maker,
            models: setup.models,
            crew: Mutex::new(setup.crew),
            policy: setup.policy,
            aliases: setup.aliases,
            handle: setup.handle,
            sandbox: setup.sandbox,
            tools: setup.tools,
            outside: Mutex::default(),
            budget: setup.budget,
            paces: setup.paces,
            store: setup.store,
            tell: setup.tell,
            job: Mutex::new(job),
            rest: Mutex::default(),
            plan: Mutex::new(plan),
            agents: Mutex::new(agents),
            switches: Mutex::new(switches),
            counts,
            allowed: Mutex::default(),
            open: Mutex::default(),
            mail: Mutex::new(mail),
            marks: Mutex::new(marks),
            hands: Mutex::default(),
            words: Mutex::default(),
            leaving: AtomicBool::new(false),
        }
    }

    // ---- what happens ----

    pub fn tell(&self, agent: Option<&str>, body: EventBody) {
        if self.leaving.load(Ordering::Relaxed) {
            return;
        }
        let told = Told {
            agent: agent.map(str::to_owned),
            at: now(),
            body,
        };
        (self.tell)(&self.id, told);
    }

    pub fn job(&self) -> Job {
        lock(&self.job).clone()
    }

    /// Tells the job as it is.
    pub fn again(&self) {
        self.change_job(|_| ());
    }

    pub fn state(&self) -> JobState {
        lock(&self.job).state.clone()
    }

    pub fn trust(&self) -> Trust {
        lock(&self.job).trust.clone()
    }

    fn change_job(&self, how: impl FnOnce(&mut Job)) {
        // Told under the lock, so that the last one told is the last one there is.
        let mut job = lock(&self.job);
        how(&mut job);
        self.tell(None, EventBody::Job { job: job.clone() });
    }

    /// While the job rests, the new state waits until it goes on.
    pub fn set_state(&self, state: JobState) {
        let mut rest = lock(&self.rest);
        let busy = is_busy(&state);
        if busy && rest.is_some() {
            *rest = Some(state);
            return;
        }
        *rest = None;
        if !busy {
            self.pause(None, false);
        }
        self.change_job(|job| job.state = state);
    }

    /// The whole job. False when there is nothing going on that could rest.
    pub fn rest(&self) -> bool {
        let mut rest = lock(&self.rest);
        let state = self.state();
        if !is_busy(&state) {
            return false;
        }
        *rest = Some(state);
        self.pause(None, true);
        self.change_job(|job| job.state = JobState::Paused);
        true
    }

    pub fn go_on(&self) {
        let mut rest = lock(&self.rest);
        if let Some(state) = rest.take() {
            self.change_job(|job| job.state = state);
        }
        self.pause(None, false);
    }

    pub fn plan(&self) -> Option<Plan> {
        lock(&self.plan).clone()
    }

    pub fn has_plan(&self, plan: Plan) {
        let mut last = lock(&self.plan);
        self.tell(None, EventBody::Plan { plan: plan.clone() });
        *last = Some(plan);
    }

    pub fn crew(&self) -> Squad {
        lock(&self.crew).clone()
    }

    pub fn set_crew(&self, crew: Squad) {
        *lock(&self.crew) = crew;
    }

    pub fn model_of(&self, agent: &str) -> String {
        let role = match agent {
            LEAD => Role::Lead,
            CHECKER => Role::Checker,
            _ => Role::Coder,
        };
        let own = lock(&self.crew).model(agent);
        own.unwrap_or_else(|| self.models.of(&role).to_owned())
    }

    /// Says what it goes to work with, for whoever looks on.
    pub fn takes_up(&self, agent: &str) {
        let (model, skills) = (self.model_of(agent), lock(&self.crew).skills(agent));
        self.change_agent(agent, |agent| (agent.model, agent.skills) = (model, skills));
    }

    fn change_agent(&self, id: &str, how: impl FnOnce(&mut Agent)) {
        // Read before anything is made of them: a lock taken inside of `Agent { .. }` is held until all of it is there.
        let (crew, model) = (self.crew(), self.model_of(id));
        let mut agents = lock(&self.agents);
        let new = !agents.contains_key(id);
        let agent = agents.entry(id.to_owned()).or_insert_with(|| Agent {
            id: id.into(),
            name: crew.name(id),
            role: match id {
                LEAD => Role::Lead,
                CHECKER => Role::Checker,
                _ => Role::Coder,
            },
            model,
            skills: crew.skills(id),
            state: AgentState::Waiting,
            part: None,
            doing: String::new(),
            waits_for: Vec::new(),
            spend: Spend {
                input: 0,
                cached: 0,
                output: 0,
                usd: Some(0.0),
            },
        });
        let before = agent.clone();
        how(agent);
        if new || *agent != before {
            self.tell(
                Some(id),
                EventBody::Agent {
                    agent: agent.clone(),
                },
            );
        }
    }

    pub fn is(&self, agent: &str, state: AgentState, doing: &str) {
        self.change_agent(agent, |agent| {
            agent.state = state;
            agent.doing = doing.into();
            agent.waits_for.clear();
        });
    }

    pub fn waits(&self, agent: &str, whom: Vec<String>) {
        self.change_agent(agent, |agent| {
            agent.state = AgentState::Waiting;
            agent.doing.clear();
            agent.waits_for = whom;
        });
    }

    pub fn has_part(&self, agent: &str, part: &str) {
        self.change_agent(agent, |agent| agent.part = Some(part.into()));
    }

    /// Everybody who was still at it when the job ended.
    pub fn send_home(&self, state: &AgentState) {
        let all: Vec<String> = lock(&self.agents)
            .values()
            .filter(|agent| {
                !matches!(
                    agent.state,
                    AgentState::Done | AgentState::Stopped | AgentState::Failed
                )
            })
            .map(|agent| agent.id.clone())
            .collect();
        for id in all {
            self.is(&id, state.clone(), "");
        }
    }

    pub fn trouble(&self, agent: Option<&str>, error: &ApiError, retry_in: Option<u64>) {
        self.tell(
            agent,
            EventBody::Trouble {
                code: error.code.clone(),
                message: error.to_string(),
                retry_in,
            },
        );
    }

    pub fn next_step(&self, agent: &str) -> u32 {
        let mut steps = lock(&self.counts.steps);
        let n = steps.entry(agent.to_owned()).or_default();
        *n += 1;
        *n
    }

    pub fn step(&self, agent: &str, step: Step) {
        self.tell(Some(agent), EventBody::Step { step });
    }

    pub fn next_run(&self) -> String {
        let n = self.counts.runs.fetch_add(1, Ordering::Relaxed) + 1;
        format!("{}-c{n}", self.id)
    }

    pub fn run(&self, agent: &str, run: Run) {
        self.tell(Some(agent), EventBody::Run { run });
    }

    /// The version of the work of an agent: up by one, or as it is.
    pub fn files_version(&self, agent: &str, up: bool) -> u32 {
        let mut files = lock(&self.counts.files);
        let version = files.entry(agent.to_owned()).or_default();
        *version += u32::from(up);
        *version
    }

    // ---- the way back ----

    pub fn hand(&self, agent: &str) -> Arc<Mutex<()>> {
        lock(&self.hands)
            .entry(agent.to_owned())
            .or_default()
            .clone()
    }

    pub fn checkpoint(&self, agent: &str, floor: &str, tree: String, title: String) {
        let mut marks = lock(&self.marks);
        let mark = Mark {
            n: marks.last + 1,
            agent: agent.into(),
            title: title.clone(),
            floor: floor.into(),
            tree,
        };
        let n = mark.n;
        marks.all.push(mark);
        let folder = folder(&self.data, &self.id);
        let written = serde_json::to_vec(&marks.all).is_ok_and(|text| {
            let new = folder.join("checkpoints.new");
            fs::write(&new, text)
                .and_then(|()| floor_repo::write::rename(&new, &folder.join(MARKS)))
                .is_ok()
        });
        if !written {
            // Nobody is shown a way back that is gone after the next start.
            marks.all.pop();
            return;
        }
        marks.last = n;
        self.tell(Some(agent), EventBody::Checkpoint { n, title });
    }

    /// The programs of the person that are on, started when they are not running yet. Without one the work goes on.
    pub fn outside(&self) -> Arc<Vec<Outside>> {
        let mut running = lock(&self.outside);
        if let Some(all) = &*running {
            return all.clone();
        }
        let folder = folder(&self.data, &self.id).join("outside");
        let on = self.tools.iter().filter(|one| one.on);
        let all = on.filter_map(|one| {
            Outside::start(one, &folder, &|| self.is_over())
                .map_err(|error| self.trouble(None, &error, None))
                .ok()
        });
        let all = Arc::new(all.collect::<Vec<_>>());
        *running = Some(all.clone());
        all
    }

    /// They end when nobody holds them any more.
    pub fn end_outside(&self) {
        lock(&self.outside).take();
    }

    /// Keeps the picture of a page and shows it to the person.
    pub fn shot(&self, agent: &str, seen: &Seen, page: String) -> Result<()> {
        let n = self.counts.shots.fetch_add(1, Ordering::Relaxed) + 1;
        let folder = folder(&self.data, &self.id).join(SHOTS);
        fs::create_dir_all(&folder)?;
        fs::write(folder.join(format!("{n}.webp")), &seen.picture)?;
        let body = EventBody::Shot {
            n,
            title: seen.title.clone(),
            page,
            troubles: seen.troubles,
        };
        self.tell(Some(agent), body);
        Ok(())
    }

    pub fn mark(&self, n: u32) -> Option<Mark> {
        lock(&self.marks).all.iter().find(|one| one.n == n).cloned()
    }

    /// Tells what a floor has changed now.
    pub fn show(&self, agent: &str, floor: &Floor) {
        if let Ok(changes) = made(&self.floors, floor) {
            let version = self.files_version(agent, true);
            let files = changed(&changes);
            self.tell(Some(agent), EventBody::Files { version, files });
        }
    }

    pub fn leave_word(&self, agent: &str, text: String) {
        let mut words = lock(&self.words);
        words.entry(agent.to_owned()).or_default().push(text);
    }

    pub fn read_words(&self, agent: &str) -> Vec<String> {
        lock(&self.words).remove(agent).unwrap_or_default()
    }

    /// Whether it still works on something, or will.
    pub fn is_at_work(&self, agent: &str) -> bool {
        lock(&self.mail).contains_key(agent)
    }

    // ---- money ----

    /// No other question to a model when a limit is reached. The one before may have gone a little over it, and so may
    /// those of others that are still being answered.
    pub fn may_spend(&self, agent: &str) -> Result<()> {
        let (most, spent) = {
            let job = lock(&self.job);
            (job.budget, job.spend.clone())
        };
        let is_limited = most.is_some() || self.budget.most()?.is_some();
        let price = self.maker.price(&self.model_of(agent), &Count::default());
        if is_limited && price.is_none() {
            // Not even the first one: afterwards nobody could tell what it cost.
            return Err(ApiError::new(
                ErrorCode::Budget,
                "Nobody knows the price of this model, so the limit cannot be kept. Write its price in the settings, 0 when it is free, or take the limit away.",
            ));
        }
        if let Some(most) = most {
            fits(most, &spent, "this job")?;
        }
        self.budget.may_spend()
    }

    pub fn pay(&self, agent: &str, count: &Count) {
        if *count == Count::default() {
            return;
        }
        let model = self.model_of(agent).to_owned();
        let cost = count.spend(self.maker.price(&model, count));
        // The bill is kept even when the program is about to end.
        let Ok(all) = self.store.pay(&self.id, agent, &model, &cost, now()) else {
            return;
        };
        self.change_job(|job| job.spend = all);
        if let Ok(own) = self.store.spent_by(&self.id, agent) {
            self.change_agent(agent, |agent| agent.spend = own);
        }
    }

    // ---- stopping and resting ----

    /// For a call to a model, which ends at once.
    pub fn stop_line(&self, agent: &str) -> watch::Receiver<bool> {
        lock(&self.switches).of(agent).stop.subscribe()
    }

    pub fn is_stopped(&self, agent: &str) -> bool {
        *lock(&self.switches).of(agent).stop.borrow()
    }

    pub fn is_over(&self) -> bool {
        lock(&self.switches).stop
    }

    /// Between two steps: rests as long as the person wants, and goes home when told to.
    pub fn breathe(&self, agent: &str) -> Going<()> {
        let mut before = None;
        loop {
            {
                let mut switches = lock(&self.switches);
                let switch = switches.of(agent);
                if *switch.stop.borrow() {
                    return Err(Halt::Stopped);
                }
                if !switch.pause {
                    break;
                }
            }
            if before.is_none() {
                before = lock(&self.agents).get(agent).cloned();
                self.change_agent(agent, |agent| agent.state = AgentState::Paused);
            }
            thread::sleep(LOOK);
        }
        if let Some(before) = before {
            self.change_agent(agent, |agent| {
                agent.state = before.state;
                agent.waits_for = before.waits_for;
            });
        }
        Ok(())
    }

    /// Waits, and still hears a stop.
    pub fn sleep(&self, agent: &str, how_long: Duration) -> Going<()> {
        let mut left = how_long;
        while !left.is_zero() {
            if self.is_stopped(agent) {
                return Err(Halt::Stopped);
            }
            let now = left.min(LOOK);
            thread::sleep(now);
            left -= now;
        }
        Ok(())
    }

    pub fn stop(&self, agent: Option<&str>) {
        let mut switches = lock(&self.switches);
        match agent {
            Some(agent) => drop(switches.of(agent).stop.send_replace(true)),
            None => {
                switches.stop = true;
                for switch in switches.all.values() {
                    switch.stop.send_replace(true);
                }
            }
        }
    }

    /// Only this one, for good.
    pub fn stay_home(&self, agent: &str) -> Result<()> {
        let file = folder(&self.data, &self.id).join(HOME);
        let mut home: Vec<String> = fs::read(&file)
            .ok()
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default();
        if !home.iter().any(|one| one == agent) {
            home.push(agent.into());
        }
        fs::create_dir_all(folder(&self.data, &self.id))?;
        fs::write(
            file,
            serde_json::to_vec(&home).map_err(std::io::Error::other)?,
        )?;
        self.stop(Some(agent));
        Ok(())
    }

    pub fn pause(&self, agent: Option<&str>, pause: bool) {
        let mut switches = lock(&self.switches);
        match agent {
            Some(agent) => switches.of(agent).pause = pause,
            None => {
                switches.pause = pause;
                for switch in switches.all.values_mut() {
                    switch.pause = pause;
                }
            }
        }
    }

    /// The program ends, the job does not.
    pub fn leave(&self) {
        self.leaving.store(true, Ordering::Relaxed);
        self.stop(None);
    }

    pub fn knows(&self, agent: &str) -> bool {
        lock(&self.agents).contains_key(agent)
    }

    // ---- questions to the person ----

    /// Whether a command may run. Waits for the answer as long as it takes.
    pub fn may(&self, agent: &str, command: &str, cwd: &str, why: &str, risk: &str) -> Going<bool> {
        if lock(&self.allowed).contains(command) {
            return Ok(true);
        }
        let n = self.counts.asks.fetch_add(1, Ordering::Relaxed) + 1;
        let id = format!("{}-q{n}", self.id);
        lock(&self.open).insert(id.clone(), None);
        self.is(agent, AgentState::Asking, command);
        let ask = Ask {
            id: id.clone(),
            command: command.into(),
            cwd: cwd.into(),
            why: why.into(),
            risk: risk.into(),
        };
        self.tell(Some(agent), EventBody::Ask { ask });
        let answer = loop {
            if let Some(Some(answer)) = lock(&self.open).get(&id) {
                break Some(answer.clone());
            }
            if self.is_stopped(agent) {
                break None;
            }
            thread::sleep(LOOK);
        };
        lock(&self.open).remove(&id);
        let Some(answer) = answer else {
            // Nobody waits for it any more.
            let answer = AskAnswer::No;
            self.tell(Some(agent), EventBody::Answered { ask: id, answer });
            return Err(Halt::Stopped);
        };
        if answer == AskAnswer::Job {
            lock(&self.allowed).insert(command.into());
        }
        self.is(agent, AgentState::Working, command);
        Ok(answer != AskAnswer::No)
    }

    /// False when nobody waits for this one.
    pub fn answer(&self, id: &str, answer: &AskAnswer) -> bool {
        let mut open = lock(&self.open);
        match open.get_mut(id) {
            Some(given @ None) => {
                *given = Some(answer.clone());
                self.tell(
                    None,
                    EventBody::Answered {
                        ask: id.into(),
                        answer: answer.clone(),
                    },
                );
                true
            }
            _ => false,
        }
    }

    // ---- notes of the person ----

    pub fn next_note(&self) -> String {
        let n = self.counts.notes.fetch_add(1, Ordering::Relaxed) + 1;
        format!("{}-n{n}", self.id)
    }

    /// From now on this agent reads notes.
    pub fn open_mail(&self, agent: &str) {
        lock(&self.mail).entry(agent.to_owned()).or_default();
    }

    /// False when this agent does not read notes, or not any more.
    pub fn post(&self, note: &Note) -> bool {
        match lock(&self.mail).get_mut(&note.note.agent) {
            Some(mail) => {
                mail.push(note.clone());
                true
            }
            None => false,
        }
    }

    pub fn read_mail(&self, agent: &str) -> Vec<Note> {
        lock(&self.mail)
            .get_mut(agent)
            .map(std::mem::take)
            .unwrap_or_default()
    }

    /// Closes it, unless there is something in it: then that comes back, and it stays open.
    pub fn close_mail(&self, agent: &str) -> Vec<Note> {
        let mut mail = lock(&self.mail);
        match mail.get_mut(agent) {
            Some(notes) if !notes.is_empty() => std::mem::take(notes),
            _ => {
                mail.remove(agent);
                Vec::new()
            }
        }
    }

    /// Nobody reads the notes of this agent any more, or of anybody. Whoever wrote one is told.
    pub fn return_mail(&self, agent: Option<&str>) {
        let returned: Vec<Note> = {
            let mut mail = lock(&self.mail);
            match agent {
                Some(agent) => mail.remove(agent).unwrap_or_default(),
                None => mail.drain().flat_map(|(_, notes)| notes).collect(),
            }
        };
        for note in returned {
            let version = self.files_version(&note.note.agent, false);
            let why = "The agent stopped before it read this.";
            self.reply(&note, false, why, version);
        }
    }

    pub fn reply(&self, note: &Note, changed: bool, text: &str, version: u32) {
        let mut note = note.clone();
        note.reply = Some(NoteReply {
            changed,
            text: text.into(),
            version,
        });
        let agent = note.note.agent.clone();
        self.tell(Some(&agent), EventBody::Note { note });
    }
}
