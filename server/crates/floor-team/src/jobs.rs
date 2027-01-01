//! The jobs from outside: begin one, say yes, stop it, take what came of it.

use crate::{
    budget::Budget,
    crew::{Barracks, Squad},
    failures::Red,
    live::{CHECKER, Going, Halt, LEAD, Live, Models, SHOTS, Setup, Tell, lock, now},
    makers::Makers,
    pace::Paces,
    plan::arrange,
    practice,
    work::{Record, build, folder, guarded, think},
};
use floor_core::{
    problem::Result,
    store::Store,
    wire::{
        AgentState, AnswerAsk, ApiError, Control, ControlAction, Crew, Diff, ErrorCode, EventBody,
        Job, JobState, NewJob, NewNotes, Note, Picture, Plan, PutCrew,
    },
};
use floor_model::Maker;
use floor_repo::{
    accept::{self, made},
    checkpoint::{forward, go_back, take_back},
    git,
    open::Projects,
    picture::picture,
    root::{Root, clean},
    worktree::{Floor, Floors},
};
use floor_tools::{
    mcp,
    policy::{Policy, Rules, rules_file},
    sandbox::Holder,
};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard},
    thread,
    time::{Duration, Instant},
};
use tokio::runtime::Handle;

/// Of a job or a note, in bytes.
const LONGEST: usize = 50_000;

fn not_now(why: &str) -> ApiError {
    ApiError::new(ErrorCode::NotNow, why)
}

fn wrong(why: &str) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, why)
}

fn nobody() -> ApiError {
    ApiError::new(ErrorCode::NotFound, "Nobody here is called that.")
}

/// The jobs that somebody works on right now.
type Busy = Arc<Mutex<Vec<String>>>;

pub struct Team {
    store: Arc<Store>,
    budget: Arc<Budget>,
    paces: Arc<Paces>,
    floors: Arc<Floors>,
    projects: Arc<Projects>,
    /// Our own folder.
    data: PathBuf,
    crew: Barracks,
    tell: Tell,
    handle: Handle,
    makers: Arc<Makers>,
    live: Mutex<HashMap<String, Arc<Live>>>,
    busy: Busy,
    /// Locks the commands of agents into their folders.
    sandbox: Arc<Holder>,
    /// Whoever begins, ends or moves on a job waits here.
    turn: Mutex<()>,
}

impl Team {
    pub fn new(
        store: Arc<Store>,
        floors: Arc<Floors>,
        projects: Arc<Projects>,
        data: PathBuf,
        models: Models,
        tell: Tell,
        handle: Handle,
    ) -> Self {
        let data_sandbox = data.join("sandbox");
        let makers = Arc::new(Makers::new(models));
        Self {
            budget: Arc::new(Budget::new(store.clone(), &data)),
            paces: Arc::new(Paces::new(&data)),
            store,
            floors,
            projects,
            crew: Barracks::new(&data, makers.clone()),
            data,
            tell,
            handle,
            makers,
            live: Mutex::default(),
            busy: Arc::default(),
            turn: Mutex::default(),
            sandbox: Arc::new(Holder::new(data_sandbox)),
        }
    }

    /// The one that the whole server uses, instead of one of its own.
    pub fn with_sandbox(mut self, sandbox: Arc<Holder>) -> Self {
        self.sandbox = sandbox;
        self
    }

    /// The folder with the skills that the person has for other programs.
    pub fn with_skills(mut self, home: PathBuf) -> Self {
        self.crew.with_home(home);
        self
    }

    pub fn crew(&self) -> Result<Crew> {
        self.crew.now()
    }

    /// Counts for the next job, and for one of which the plan still waits for a yes.
    pub fn put_crew(&self, wanted: PutCrew) -> Result<Crew> {
        let _turn = self.turn();
        self.crew.put(wanted)
    }

    /// The team as it is now, for a job that has not begun to change anything.
    fn muster(&self, live: &Live) -> Result<()> {
        let crew = self.crew.ready()?;
        crew.keep(&folder(&self.data, &live.id))?;
        live.set_crew(crew);
        Ok(())
    }

    pub fn set_maker(&self, maker: Option<Arc<dyn Maker>>) {
        self.makers.set_usual(maker);
    }

    pub fn makers(&self) -> &Arc<Makers> {
        &self.makers
    }

    /// The most money for a day, and what is spent of it.
    pub fn budget(&self) -> &Budget {
        &self.budget
    }

    /// How many agents and jobs may be at work at the same time.
    pub fn paces(&self) -> &Paces {
        &self.paces
    }

    pub(crate) fn data(&self) -> &Path {
        &self.data
    }

    pub(crate) fn store(&self) -> &Arc<Store> {
        &self.store
    }

    fn turn(&self) -> MutexGuard<'_, ()> {
        lock(&self.turn)
    }

    /// The job as it is worked on, or made ready again from what was written down.
    fn live(&self, id: &str) -> Result<Arc<Live>> {
        let mut all = lock(&self.live);
        if let Some(live) = all.get(id) {
            return Ok(live.clone());
        }
        let job = self.store.job(id)?;
        let past = self.store.events(id)?;
        let project = self.projects.root(&job.project)?;
        let own = rules_file(&self.data, &job.project);
        let theirs = project.dir().join(".floor-six/rules.json");
        let mut mine = Rules::read(&own)?;
        // Whoever typed the command of the tests wants it to run.
        mine.run.extend(self.projects.tests(&job.project)?.own);
        let setup = Setup {
            test: self.projects.now(&job.project)?.test,
            policy: Policy::new(mine, Rules::read(&theirs)?),
            aliases: git::aliases(&project),
            project,
            floors: self.floors.clone(),
            data: self.data.clone(),
            maker: self.makers.clone(),
            models: self.makers.roles(),
            crew: match Squad::kept(&folder(&self.data, id))? {
                Some(crew) => crew,
                None => self.crew.ready()?,
            },
            handle: self.handle.clone(),
            budget: self.budget.clone(),
            paces: self.paces.clone(),
            store: self.store.clone(),
            tell: self.tell.clone(),
            sandbox: self.sandbox.clone(),
            tools: mcp::read(&self.data, &job.project)?,
        };
        let live = Arc::new(Live::new(job, setup, &past));
        all.insert(id.into(), live.clone());
        Ok(live)
    }

    fn is_busy(&self, id: &str) -> bool {
        lock(&self.busy).iter().any(|one| one == id)
    }

    /// Whether work may begin at all.
    fn may_begin(&self, project: &Root) -> Result<()> {
        practice::check(project, &self.data)?;
        self.makers.any()?;
        self.budget.may_spend()?;
        if lock(&self.busy).len() >= self.paces.now().jobs as usize {
            return Err(not_now(
                "As many jobs as you allow are going on already. Wait for one of them, or stop it.",
            ));
        }
        Ok(())
    }

    /// Works on a job on a thread of its own. `then` is its state when that goes well.
    fn begin(
        &self,
        live: &Arc<Live>,
        then: JobState,
        how: impl FnOnce(&Live) -> Going<()> + Send + 'static,
    ) -> Result<()> {
        let (live, busy) = (live.clone(), self.busy.clone());
        let id = live.id.clone();
        lock(&busy).push(id.clone());
        let started = thread::Builder::new().name(id.clone()).spawn(move || {
            let (state, home) = match guarded(|| how(&live)) {
                Ok(()) => (then, None),
                Err(Halt::Stopped) => (JobState::Stopped, Some(AgentState::Stopped)),
                Err(Halt::Failed(error)) => {
                    live.trouble(None, &error, None);
                    (JobState::Failed, Some(AgentState::Failed))
                }
            };
            if let Some(home) = home {
                live.send_home(&home);
            }
            live.end_outside();
            live.return_mail(None);
            // Before the state is told: whoever reads it may want to go on at once.
            lock(&busy).retain(|one| *one != live.id);
            live.set_state(state);
        });
        if let Err(error) = started {
            lock(&self.busy).retain(|one| *one != id);
            return Err(error.into());
        }
        Ok(())
    }

    pub fn new_job(&self, mut wanted: NewJob) -> Result<Job> {
        let project = self.projects.root(&wanted.project)?;
        if wanted.text.trim().is_empty() {
            return Err(wrong("Say what the job is."));
        }
        if wanted.text.len() > LONGEST {
            return Err(ApiError::new(ErrorCode::TooLarge, "The job is too long."));
        }
        if wanted
            .budget
            .is_some_and(|one| !one.is_finite() || one <= 0.0)
        {
            return Err(wrong("The limit has to be more than nothing."));
        }
        for file in &mut wanted.files {
            let folder = file.ends_with('/');
            *file = clean(file)?;
            if folder && !file.is_empty() {
                file.push('/');
            }
        }
        let _turn = self.turn();
        self.may_begin(&project)?;
        // Before anything is written down, so that a skill that is gone leaves no job behind.
        let crew = self.crew.ready()?;
        let job = self.store.new_job(&wanted, now())?;
        crew.keep(&folder(&self.data, &job.id))?;
        let live = self.live(&job.id)?;
        // The store has written it down by itself, and the page does not know it yet.
        live.again();
        let files = wanted.files;
        self.begin(&live, JobState::Approval, move |live| {
            think(live, &files, &[])
        })?;
        Ok(job)
    }

    pub fn approve(&self, id: &str, plan: Plan) -> Result<()> {
        let _turn = self.turn();
        let live = self.live(id)?;
        if live.state() != JobState::Approval {
            return Err(not_now("There is no plan that waits for a yes."));
        }
        let last = live
            .plan()
            .ok_or_else(|| not_now("There is no plan yet."))?;
        if plan.version != last.version {
            return Err(ApiError::new(
                ErrorCode::Changed,
                "There is a newer plan than this one.",
            ));
        }
        let mut plan = arrange(plan, &self.crew.ready()?.coders())?;
        self.may_begin(&live.project)?;
        self.muster(&live)?;
        let changed = plan != last;
        plan.version += u32::from(changed);
        let mut record = Record::read(&self.data, id)?;
        record.plan = Some(plan.clone());
        record.write(&self.data, id)?;
        // From the first moment on, also while the tests run before anybody begins.
        for part in plan.parts.iter().filter(|part| part.agent != CHECKER) {
            live.open_mail(&part.agent);
        }
        if changed {
            live.has_plan(plan);
        }
        live.set_state(JobState::Working);
        self.begin(&live, JobState::Ready, build)
    }

    pub fn control(&self, id: &str, wanted: &Control) -> Result<()> {
        let _turn = self.turn();
        let live = self.live(id)?;
        let state = live.state();
        if matches!(
            state,
            JobState::Ready | JobState::Accepted | JobState::Stopped | JobState::Failed
        ) {
            return Err(not_now("This job is over."));
        }
        // Nothing goes on without the lead, so that one stands for all.
        if let Some(agent) = wanted.agent.as_deref().filter(|agent| *agent != LEAD) {
            if !live.knows(agent) {
                return Err(nobody());
            }
            match wanted.action {
                ControlAction::Stop => live.stay_home(agent)?,
                ControlAction::Pause | ControlAction::Resume if live.is_stopped(agent) => {
                    return Err(not_now(
                        "This agent was sent home and does not come back in this job.",
                    ));
                }
                ControlAction::Resume if state == JobState::Paused => {
                    return Err(not_now("The whole job rests. Go on with all of it."));
                }
                ControlAction::Pause => live.pause(Some(agent), true),
                ControlAction::Resume => live.pause(Some(agent), false),
            }
            return Ok(());
        }
        match wanted.action {
            ControlAction::Stop if self.is_busy(id) => live.stop(None),
            ControlAction::Stop => {
                live.send_home(&AgentState::Stopped);
                live.return_mail(None);
                live.set_state(JobState::Stopped);
            }
            ControlAction::Pause => {
                if !live.rest() && state != JobState::Paused {
                    return Err(not_now("Nobody is at work."));
                }
            }
            ControlAction::Resume if state != JobState::Paused => {
                return Err(not_now("The job does not rest."));
            }
            ControlAction::Resume if self.is_busy(id) => live.go_on(),
            // The server ended in between. What is finished stays finished.
            ControlAction::Resume => {
                self.may_begin(&live.project)?;
                if Record::read(&self.data, id)?.plan.is_some() {
                    live.set_state(JobState::Working);
                    return self.begin(&live, JobState::Ready, build);
                }
                let files = self.store.files(id)?;
                let notes = live.read_mail(LEAD);
                return self.think_again(&live, files, notes);
            }
        }
        Ok(())
    }

    pub fn notes(&self, id: &str, wanted: NewNotes) -> Result<Vec<Note>> {
        let _turn = self.turn();
        let live = self.live(id)?;
        if wanted.notes.is_empty() || wanted.notes.len() > 100 {
            return Err(wrong("Send between one and a hundred notes."));
        }
        for note in &wanted.notes {
            let agent = note.agent.as_str();
            if !live.crew().has(agent) {
                return Err(nobody());
            }
            if note.text.trim().is_empty() || note.text.len() > LONGEST {
                return Err(wrong("A note needs some words, and not too many."));
            }
        }
        let planned = live.state() == JobState::Approval;
        if planned && wanted.notes.iter().any(|note| note.agent == LEAD) {
            self.may_begin(&live.project)?;
        }
        let mut plan = Vec::new();
        let mut all = Vec::new();
        for note in wanted.notes {
            let note = Note {
                id: live.next_note(),
                note,
                reply: None,
            };
            let agent = note.note.agent.as_str();
            live.tell(Some(agent), EventBody::Note { note: note.clone() });
            if planned && agent == LEAD {
                plan.push(note.clone());
            } else if !live.post(&note) {
                let why = match agent {
                    LEAD => "The lead only reads notes about a plan that waits for your yes.",
                    CHECKER => "The checker makes up its own mind. Write to whoever made it.",
                    _ => "This agent is not at work, so nothing was changed.",
                };
                live.reply(&note, false, why, note.note.version);
            }
            all.push(note);
        }
        if !plan.is_empty() {
            let files = self.store.files(id)?;
            self.muster(&live)?;
            self.think_again(&live, files, plan)?;
        }
        Ok(all)
    }

    /// A plan, with an answer to every note about the one before.
    fn think_again(&self, live: &Arc<Live>, files: Vec<String>, notes: Vec<Note>) -> Result<()> {
        live.set_state(JobState::Planning);
        self.begin(live, JobState::Approval, move |live| {
            let done = think(live, &files, &notes);
            if done.is_err() {
                // Nobody waits for an answer that never comes.
                for note in &notes {
                    live.reply(note, false, "There is no new plan.", note.note.version);
                }
            }
            done
        })
    }

    pub fn answer(&self, id: &str, answer: &AnswerAsk) -> Result<()> {
        // The number of the job is in front.
        let job = id.split('-').next().unwrap_or_default();
        let live = lock(&self.live).get(job).cloned();
        if live.is_some_and(|live| live.answer(id, &answer.answer)) {
            Ok(())
        } else {
            Err(not_now("Nobody waits for this answer any more."))
        }
    }

    fn is_there(&self, floor: &Floor) -> Result<()> {
        if self.floors.list().contains(floor) {
            return Ok(());
        }
        Err(ApiError::new(
            ErrorCode::NotFound,
            "This work was cleaned up already.",
        ))
    }

    /// A page as an agent saw it.
    pub fn shot(&self, id: &str, n: u32) -> Result<Picture> {
        // So that nothing but the number of a job names a folder.
        self.store.job(id)?;
        let folder = Root::new(&folder(&self.data, id).join(SHOTS))?;
        picture(&folder, &format!("{n}.webp"))
    }

    /// What one agent changed, or everything together.
    pub fn diff(&self, id: &str, agent: Option<&str>) -> Result<Diff> {
        self.store.job(id)?;
        let record = Record::read(&self.data, id)?;
        let floor = match agent {
            None => record.draft.as_ref(),
            Some(agent) => record.floors.get(agent),
        };
        let Some(floor) = floor else {
            return Ok(Diff { files: Vec::new() });
        };
        self.is_there(floor)?;
        Ok(made(&self.floors, floor)?.shown())
    }

    /// Puts the draft into the project, only because the person pressed it. Whoever calls this keeps everybody else from
    /// changing files meanwhile. Gives back the project and the paths that changed.
    pub fn accept(&self, id: &str, files: Option<&[String]>) -> Result<(String, Vec<String>)> {
        let _turn = self.turn();
        let live = self.live(id)?;
        if live.state() != JobState::Ready {
            return Err(not_now("There is nothing to accept."));
        }
        practice::check(&live.project, &self.data)?;
        let record = Record::read(&self.data, id)?;
        let draft = record.draft()?;
        self.is_there(draft)?;
        let keep = folder(&self.data, id).join("undo");
        // Still there: the program ended in the middle of this. First back to the beginning.
        if let Err(error) = accept::undo(&live.project, &keep)
            && error.code != ErrorCode::NotNow
        {
            return Err(error);
        }
        let paths = accept::accept(&self.floors, draft, &live.project, files, &keep)?;
        live.set_state(JobState::Accepted);
        Ok((live.job().project, paths))
    }

    pub fn undo(&self, id: &str) -> Result<(String, Vec<String>)> {
        let _turn = self.turn();
        let live = self.live(id)?;
        if live.state() != JobState::Accepted {
            return Err(not_now("Nothing of this job is in the project."));
        }
        let paths = accept::undo(&live.project, &folder(&self.data, id).join("undo"))?;
        live.set_state(JobState::Ready);
        Ok((live.job().project, paths))
    }

    /// Puts the files of an agent back to before one of its changes. The project of the person is never touched by this.
    pub fn go_back(&self, id: &str, n: u32) -> Result<()> {
        let _turn = self.turn();
        let live = self.live(id)?;
        let mark = live.mark(n).ok_or_else(|| {
            ApiError::new(
                ErrorCode::NotFound,
                "There is no such checkpoint in this job.",
            )
        })?;
        let all = self.floors.list();
        let floor = all.iter().find(|floor| floor.key == mark.floor);
        let floor = floor.ok_or_else(|| {
            ApiError::new(ErrorCode::NotFound, "This work was cleaned up already.")
        })?;
        let new = |name: &str| folder(&self.data, id).join(format!("{name}-{n}-{}", now()));
        let hand = live.hand(&mark.agent);
        let Ok(_still) = hand.try_lock() else {
            return Err(not_now(
                "This agent is in the middle of a step, or its work is being checked. Try again in a moment, or pause it first.",
            ));
        };
        let mut record = Record::read(&self.data, id)?;
        let is_in = record.merged.contains(&mark.floor);
        if live.state() == JobState::Ready && is_in {
            let draft = record.draft()?.clone();
            let (first, second) = (new("draft-back"), new("back"));
            take_back(&self.floors, floor, &mark.tree, &draft, &first)?;
            if let Err(error) = go_back(&self.floors, floor, &mark.tree, &second) {
                forward(&self.floors, &draft, &first)?;
                return Err(error);
            }
            record.tree = Some(self.floors.snapshot(&draft)?);
            // Nobody has seen it like this yet.
            (record.green, record.red) = (None, Red::default());
            record.write(&self.data, id)?;
            live.show(&mark.agent, floor);
            let (version, text) = self.last_summary(id)?;
            let more = format!(
                "You took back what {} did since \"{}\". The tests were not run again after that.",
                live.crew().name(&mark.agent),
                mark.title
            );
            let text = format!("{text}\n\n{more}").trim().to_owned();
            live.tell(
                None,
                EventBody::Summary {
                    version: version + 1,
                    text,
                },
            );
            return Ok(());
        }
        let is_now = record
            .floors
            .get(&mark.agent)
            .is_some_and(|one| one.key == mark.floor);
        if is_in || !is_now || !self.is_busy(id) || !live.is_at_work(&mark.agent) {
            return Err(not_now(
                "This work cannot go back right now. It can while its agent is at work on it, and again when the job is ready.",
            ));
        }
        go_back(&self.floors, floor, &mark.tree, &new("back"))?;
        live.show(&mark.agent, floor);
        live.leave_word(
            &mark.agent,
            format!(
                "The person put your files back to how they were at \"{}\". What you changed after that is gone. Read the files again before you go on, and do not simply do the same once more.",
                mark.title
            ),
        );
        Ok(())
    }

    fn last_summary(&self, id: &str) -> Result<(u32, String)> {
        let past = self.store.events(id)?;
        let last = past.into_iter().rev().find_map(|told| match told.body {
            EventBody::Summary { version, text } => Some((version, text)),
            _ => None,
        });
        Ok(last.unwrap_or_default())
    }

    /// The program ends. The jobs rest until somebody goes on with them after the next start.
    pub fn leave(&self, patience: Duration) {
        // Nobody begins anything any more.
        let _turn = self.turn();
        for live in lock(&self.live).values() {
            live.leave();
        }
        let until = Instant::now() + patience;
        while !lock(&self.busy).is_empty() && Instant::now() < until {
            thread::sleep(Duration::from_millis(20));
        }
    }
}

#[cfg(test)]
mod tests;
