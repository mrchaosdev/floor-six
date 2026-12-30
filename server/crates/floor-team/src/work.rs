//! What a job does from its first question to its summary. Everything here waits, on a thread of its own.

use crate::{
    agent::{Kit, Outcome, Talk, as_data, note_text},
    failures::{Compared, Red, Tests, list},
    live::{CHECKER, Going, Halt, LEAD, Live, lock},
    plan,
    review::{as_text, notes_text, review},
    schedule::{Board, State},
    tools,
};
use floor_core::{
    problem::Result,
    wire::{
        AgentState, ApiError, Conflict, ErrorCode, EventBody, GitMark, JobState, Merge, MergeState,
        Note, Plan, PlanPart, Review, ReviewNote,
    },
};
use floor_repo::{
    accept::made,
    diff::Changes,
    merge::{Merged, merge, take_out},
    root::Root,
    worktree::{Floor, Start},
};
use floor_tools::edit::Own;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs, io,
    panic::{AssertUnwindSafe, catch_unwind},
    path::{Path, PathBuf},
    sync::{Mutex, mpsc},
    thread,
};

const LEAD_PROMPT: &str = include_str!("../prompts/lead.md");
const CODER_PROMPT: &str = include_str!("../prompts/coder.md");
const SUMMARY_PROMPT: &str = include_str!("../prompts/summary.md");

/// The name of the floor where everything comes together.
pub const DRAFT: &str = "draft";
/// How often the same part is sent back before the person is asked.
const MOST_RETURNS: u32 = 2;

/// What has to be known to go on after a restart. Lives in the folder of the job.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Record {
    pub draft: Option<Floor>,
    /// Nothing before the person said yes.
    pub plan: Option<Plan>,
    /// All files of the draft after the last part that went in.
    pub tree: Option<String>,
    /// The parts that are in it.
    pub done: Vec<String>,
    /// Who changed a file last.
    pub owners: HashMap<String, String>,
    /// Whether the tests pass in the draft. Nothing when that is not known.
    pub green: Option<bool>,
    /// Which ones fail there.
    #[serde(default)]
    pub red: Red,
    /// Tests failed before a part and after it, and nobody can tell whether they are the same ones.
    #[serde(default)]
    pub unsure: bool,
    /// The floors of which the work is in the draft.
    #[serde(default)]
    pub merged: Vec<String>,
    /// How many merges were tried. Each has a way back of its own.
    pub merges: u32,
    /// The last floor of every coder.
    pub floors: HashMap<String, Floor>,
}

pub fn folder(data: &Path, job: &str) -> PathBuf {
    data.join("work").join(job)
}

impl Record {
    pub fn read(data: &Path, job: &str) -> Result<Self> {
        match fs::read(folder(data, job).join("record.json")) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            text => serde_json::from_slice(&text?).map_err(|error| {
                ApiError::new(ErrorCode::Internal, "The record of the job cannot be read.")
                    .with(error)
            }),
        }
    }

    pub fn write(&self, data: &Path, job: &str) -> Result<()> {
        let folder = folder(data, job);
        fs::create_dir_all(&folder)?;
        let text = serde_json::to_vec(self).map_err(io::Error::other)?;
        // Never half a record, whenever the program ends.
        let new = folder.join("record.new");
        fs::write(&new, text)?;
        floor_repo::write::rename(&new, &folder.join("record.json"))?;
        Ok(())
    }

    pub fn tests(&self) -> Tests {
        Tests {
            good: self.green,
            red: self.red.clone(),
        }
    }

    pub fn draft(&self) -> Result<&Floor> {
        self.draft
            .as_ref()
            .ok_or_else(|| ApiError::new(ErrorCode::NotNow, "Nothing has been put together yet."))
    }
}

/// A part of the server that breaks takes nobody along.
pub fn guarded<T>(how: impl FnOnce() -> Going<T>) -> Going<T> {
    catch_unwind(AssertUnwindSafe(how)).unwrap_or_else(|_| {
        Err(ApiError::new(ErrorCode::Internal, "Something in the server broke.").into())
    })
}

/// The plan, or a new one after notes about the last.
pub fn think(live: &Live, files: &[String], notes: &[Note]) -> Going<()> {
    let mut record = Record::read(&live.data, &live.id)?;
    live.is(LEAD, AgentState::Thinking, "");
    let draft = match record.draft.clone() {
        Some(draft) => draft,
        None => {
            let start = Start::now(&live.project)?;
            let draft = live.floors.make(&start, &live.id, DRAFT)?;
            record.draft = Some(draft.clone());
            record.write(&live.data, &live.id)?;
            draft
        }
    };
    let root = Root::new(&live.floors.folder(&draft))?;
    let mut words = format!(
        "The job, in the words of the person:\n{}\n",
        live.job().text
    );
    if !files.is_empty() {
        words.push_str(&format!("\nThe person pointed at: {}\n", files.join(", ")));
        if files.iter().any(|file| file.ends_with('/')) {
            words.push_str("A path that ends in / is a folder: look at what is in it.\n");
        }
    }
    if let Some(test) = &live.test {
        words.push_str(&format!("\nThe tests run with: {test}\n"));
    }
    let last = live.plan();
    if let Some(last) = &last {
        let text = serde_json::to_string_pretty(last).unwrap_or_default();
        words.push_str(&format!("\nThis was your plan before:\n{text}\n"));
    }
    if !notes.is_empty() {
        words.push_str("\nThe person wrote notes about it. Change the plan where they are right, and answer every one in `answers`.\n");
        for note in notes {
            words.push_str(&format!("\n{}\n", note_text(note)));
        }
    }
    let version = last.map_or(1, |plan| plan.version + 1);
    let coders = live.crew().coders();
    let mut talk = Talk::new(live, LEAD, "lead", LEAD_PROMPT, Kit::Look(root));
    words.push_str(&talk.guide());
    let handed = talk.go(&words, &|input, _| {
        let (_, answers) = plan::read(input, version, &coders)?;
        let open = notes
            .iter()
            .find(|note| !answers.iter().any(|answer| answer.note == note.id));
        open.map_or(Ok(()), |note| {
            let why = format!("The note {} has no answer.", note.id);
            Err(ApiError::new(ErrorCode::BadRequest, why))
        })
    })?;
    let Outcome::Handed(input) = handed else {
        return Err(ApiError::new(ErrorCode::Internal, "There is no plan.").into());
    };
    let (plan, answers) = plan::read(&input, version, &coders)?;
    live.breathe(LEAD)?;
    live.has_plan(plan);
    for note in notes {
        if let Some(answer) = answers.iter().find(|answer| answer.note == note.id) {
            live.reply(note, answer.changed, &answer.text, version);
        }
    }
    live.is(LEAD, AgentState::Done, "");
    Ok(())
}

struct Desk<'a> {
    live: &'a Live,
    draft: Floor,
    record: Mutex<Record>,
    /// The checker does one thing at a time.
    checker: Mutex<()>,
    checks: bool,
}

enum Put {
    In,
    /// Tests fail with this part that did not fail before. Which ones, and what they say.
    Red(String, String),
    Clash,
}

/// Runs the tests in a copy that is thrown away afterwards, so that nothing they leave behind gets into the draft.
fn try_out(live: &Live, draft: &Floor, tree: &str) -> Going<(Tests, String)> {
    let Some(test) = &live.test else {
        return Ok((Tests::default(), String::new()));
    };
    let start = Start::at(draft, tree)?;
    let floor = live.floors.make(&start, &live.id, "trial")?;
    let tried = Root::new(&live.floors.folder(&floor))
        .map_err(Halt::from)
        .and_then(|root| {
            let why = "To see whether everything works together.";
            tools::attempt(live, LEAD, &root, test, why)
        });
    // The next start cleans up what does not go now.
    let _ = live.floors.remove(&floor);
    let tried = tried?;
    Ok((tried.ended, tried.text))
}

impl Desk<'_> {
    fn record(&self) -> Record {
        lock(&self.record).clone()
    }

    fn merged(&self, part: &PlanPart, state: MergeState, conflicts: Vec<Conflict>) {
        let merge = Merge {
            part: part.id.clone(),
            state,
            conflicts,
        };
        self.live.tell(None, EventBody::Merge { merge });
    }

    /// One part after the other: whoever comes in between waits for the tests of the one before.
    fn put_in(&self, part: &PlanPart, work: &Floor) -> Going<Put> {
        let live = self.live;
        let mut record = lock(&self.record);
        live.breathe(&part.agent)?;
        self.merged(part, MergeState::Running, Vec::new());
        record.merges += 1;
        record.write(&live.data, &live.id)?;
        let keep = folder(&live.data, &live.id).join(format!("keep-{}", record.merges));
        let (paths, tree) = match merge(&live.floors, &self.draft, work, &keep)? {
            Merged::Clean { paths, tree } => (paths, tree),
            Merged::Conflict(paths) => {
                let who = |path: &String| {
                    let before = record.owners.get(path);
                    before.into_iter().chain([&part.agent]).cloned().collect()
                };
                let conflicts = paths
                    .into_iter()
                    .map(|path| Conflict {
                        agents: who(&path),
                        path,
                    })
                    .collect();
                self.merged(part, MergeState::Conflict, conflicts);
                return Ok(Put::Clash);
            }
        };
        let tried = if paths.is_empty() {
            Ok((record.tests(), String::new()))
        } else {
            try_out(live, &self.draft, &tree)
        };
        let (tests, text) = match tried {
            Ok(tried) => tried,
            Err(halt) => {
                take_out(&live.floors, &self.draft, &keep)?;
                return Err(halt);
            }
        };
        match tests.since(&record.tests()) {
            Compared::Fine => {}
            Compared::Unknown => record.unsure = true,
            Compared::Worse(why) => {
                take_out(&live.floors, &self.draft, &keep)?;
                self.merged(part, MergeState::Conflict, Vec::new());
                return Ok(Put::Red(why, text));
            }
        }
        for path in paths {
            record.owners.insert(path, part.agent.clone());
        }
        record.tree = Some(tree);
        record.green = tests.good;
        record.red = tests.red;
        record.done.push(part.id.clone());
        record.merged.push(work.key.clone());
        record.write(&live.data, &live.id)?;
        self.merged(part, MergeState::Clean, Vec::new());
        Ok(Put::In)
    }

    /// Nothing when there is nobody to check it.
    fn check(
        &self,
        part: &PlanPart,
        work: &Floor,
        round: u32,
        before: &[ReviewNote],
        tests: &Tests,
    ) -> Going<Option<Review>> {
        let live = self.live;
        let _turn = lock(&self.checker);
        if !self.checks || live.is_stopped(CHECKER) {
            return Ok(None);
        }
        match review(live, part, work, round, before, tests) {
            // Only the checker was sent home.
            Err(Halt::Stopped) if !live.is_over() => {
                live.is(CHECKER, AgentState::Stopped, "");
                Ok(None)
            }
            Err(halt) => {
                live.waits(CHECKER, Vec::new());
                Err(halt)
            }
            Ok(review) => {
                live.waits(CHECKER, Vec::new());
                Ok(Some(review))
            }
        }
    }

    fn part(&self, part: &PlanPart) -> Going<()> {
        let (live, agent) = (self.live, part.agent.as_str());
        let (mut round, mut returns) = (0, 0);
        let mut words = format!(
            "The whole job, in the words of the person:\n{}\n\nYour part: {}\n{}\nIt is done when: {}\n",
            live.job().text,
            part.title,
            part.brief,
            part.done
        );
        if !part.files.is_empty() {
            words.push_str(&format!("Probably in: {}\n", part.files.join(", ")));
        }
        if let Some(test) = &live.test {
            words.push_str(&format!("The tests run with: {test}\n"));
        }
        // Somebody else may be faster in the same file. Then it is done once more, on top of that.
        for _ in 0..2 {
            // The checker judges by what was there when this part began, not by what others did since.
            let (floor, tests) = {
                let mut record = lock(&self.record);
                let tree = match &record.tree {
                    Some(tree) => tree.clone(),
                    None => live.floors.snapshot(&self.draft)?,
                };
                let start = Start::at(&self.draft, &tree)?;
                let floor = live.floors.make(&start, &live.id, agent)?;
                record.floors.insert(agent.into(), floor.clone());
                record.write(&live.data, &live.id)?;
                (floor, record.tests())
            };
            live.has_part(agent, &part.id);
            live.open_mail(agent);
            let kit = Kit::Change {
                own: Own::new(&live.floors, &floor)?,
                floor: Box::new(floor.clone()),
            };
            let thread = format!("coder:{}", part.id);
            let mut talk = Talk::new(live, agent, &thread, CODER_PROMPT, kit);
            let mut now = format!("{words}{}", talk.guide());
            let mut before = Vec::new();
            loop {
                talk.go(&now, &|_, _| Ok(()))?;
                // From here on its files stand still, until it goes on with them.
                let hand = live.hand(agent);
                let _still = lock(&hand);
                if let Some(back) = talk.went_back() {
                    now = back;
                    continue;
                }
                live.waits(agent, vec![CHECKER.into()]);
                round += 1;
                if let Some(review) = self.check(part, &floor, round, &before, &tests)?
                    && !review.passed
                {
                    if returns < MOST_RETURNS {
                        returns += 1;
                        now = format!(
                            "Somebody else checked your work and sends it back:\n{}\nRepair it. Where a note is wrong, leave the code and say why.",
                            notes_text(&review.notes)
                        );
                        before = review.notes;
                        continue;
                    }
                    let what = format!("Take \"{}\" as it is", part.title);
                    let risk = "This part was sent back again and again, and is still not right for the checker. No leaves it out, with everything that needs it.";
                    let why = notes_text(&review.notes);
                    if !live.may(agent, &what, &floor.key, &why, risk)? {
                        return Err(ApiError::new(
                            ErrorCode::NotNow,
                            "The checker was not satisfied, and you left this part out.",
                        )
                        .into());
                    }
                }
                if let Some(late) = talk.late_notes() {
                    now = late;
                    continue;
                }
                live.waits(agent, vec![LEAD.into()]);
                match self.put_in(part, &floor)? {
                    Put::In => return Ok(()),
                    Put::Clash => break,
                    Put::Red(why, text) => {
                        returns += 1;
                        if returns > MOST_RETURNS {
                            let why =
                                format!("This part does not go in, because it breaks tests. {why}");
                            return Err(ApiError::new(ErrorCode::NotNow, why).into());
                        }
                        live.open_mail(agent);
                        now = format!(
                            "Your work was put together with that of the others, and that breaks tests:\n{}\nRepair it in your copy.",
                            as_data(talk.mark(), "tests", &format!("{why}\n{text}"))
                        );
                    }
                }
            }
            let old = as_text(&made(&live.floors, &floor)?.shown());
            words.push_str(&format!(
                "\nYou did this before, but somebody else changed the same files in the meantime. Their work is in your copy now. Do yours again on top of it. This was yours:\n{}\n",
                as_data(talk.mark(), "changes", &old)
            ));
        }
        Err(ApiError::new(
            ErrorCode::Changed,
            "This part does not fit together with the others, also at the second try.",
        )
        .into())
    }
}

/// Gives back what is in the draft. A merge that was cut off is taken out first.
fn recover(live: &Live, draft: &Floor, record: &Record) -> Result<String> {
    let now = live.floors.snapshot(draft)?;
    if record.tree.as_ref().is_none_or(|tree| *tree == now) {
        return Ok(now);
    }
    let keep = folder(&live.data, &live.id).join(format!("keep-{}", record.merges));
    take_out(&live.floors, draft, &keep)?;
    let now = live.floors.snapshot(draft)?;
    if record.tree.as_ref() == Some(&now) {
        Ok(now)
    } else {
        let error = ApiError::new(ErrorCode::Internal, "The draft is not as it was left.");
        let tree = record.tree.as_deref().unwrap_or(&draft.start);
        Err(match Changes::between(draft, tree, &now) {
            Ok(changes) => {
                let files = changes.shown().files;
                let paths: Vec<_> = files.into_iter().map(|file| file.path).collect();
                error.with(paths.join(", "))
            }
            Err(_) => error,
        })
    }
}

/// Everything after the person said yes, or what is left of it.
pub fn build(live: &Live) -> Going<()> {
    let mut record = Record::read(&live.data, &live.id)?;
    let draft = record.draft()?.clone();
    let plan = record
        .plan
        .clone()
        .ok_or_else(|| ApiError::new(ErrorCode::NotNow, "The plan was not approved yet."))?;
    live.is(LEAD, AgentState::Working, "");
    let tree = recover(live, &draft, &record)?;
    // Written down before the first merge, so that there always is something to go back to.
    record.tree = Some(tree.clone());
    record.write(&live.data, &live.id)?;
    if record.green.is_none() {
        let tests = try_out(live, &draft, &tree)?.0;
        (record.green, record.red) = (tests.good, tests.red);
        record.write(&live.data, &live.id)?;
    }

    let (check, parts): (Vec<_>, Vec<_>) = plan
        .parts
        .into_iter()
        .partition(|part| part.agent == CHECKER);
    let check = check.into_iter().next();
    let most = live.paces.now().agents as usize;
    let mut board = Board::new(parts.clone(), &record.done, most);
    // Backwards, so that everybody shows the first of their parts.
    for part in board.with(State::Waiting).into_iter().rev() {
        live.open_mail(&part.agent);
        let whom = part
            .after
            .iter()
            .filter_map(|id| parts.iter().find(|part| part.id == *id))
            .map(|part| part.agent.clone())
            .collect();
        live.has_part(&part.agent, &part.id);
        live.waits(&part.agent, whom);
    }
    if check.is_some() {
        live.waits(CHECKER, Vec::new());
    }
    live.waits(LEAD, Vec::new());
    let desk = Desk {
        live,
        draft,
        record: Mutex::new(record),
        checker: Mutex::default(),
        checks: check.is_some(),
    };
    work_through(&desk, &mut board);
    if live.is_over() {
        return Err(Halt::Stopped);
    }
    live.breathe(LEAD)?;
    finish(&desk, &board, check)
}

fn work_through(desk: &Desk, board: &mut Board) {
    let live = desk.live;
    let (tell, hear) = mpsc::channel();
    thread::scope(|scope| {
        let mut busy = 0;
        loop {
            if !live.is_over() {
                for part in board.next() {
                    busy += 1;
                    let tell = tell.clone();
                    scope.spawn(move || {
                        let done = guarded(|| desk.part(&part));
                        // Somebody always listens as long as one of these is there.
                        let _ = tell.send((part, done));
                    });
                }
            }
            if busy == 0 {
                return;
            }
            let Ok((part, done)) = hear.recv() else {
                return;
            };
            busy -= 1;
            part_is_over(live, board, &part, done);
        }
    });
}

fn part_is_over(live: &Live, board: &mut Board, part: &PlanPart, done: Going<()>) {
    let agent = part.agent.as_str();
    let good = done.is_ok();
    match done {
        Ok(()) => live.is(agent, AgentState::Done, ""),
        Err(Halt::Stopped) => live.is(agent, AgentState::Stopped, ""),
        Err(Halt::Failed(error)) => {
            live.trouble(Some(agent), &error, None);
            live.is(agent, AgentState::Failed, "");
        }
    }
    let skipped = board.over(&part.id, good);
    for lost in &skipped {
        let why = format!(
            "\"{}\" did not begin, because it needs \"{}\".",
            lost.title, part.title
        );
        let error = ApiError::new(ErrorCode::NotNow, why);
        live.trouble(Some(&lost.agent), &error, None);
    }
    for id in skipped.iter().chain([part]).map(|part| &part.agent) {
        let mut left = board.with(State::Waiting);
        left.extend(board.with(State::Busy));
        if left.iter().any(|part| part.agent == *id) {
            live.open_mail(id);
            continue;
        }
        live.return_mail(Some(id));
        if *id != part.agent {
            live.is(id, AgentState::Stopped, "");
        }
    }
}

fn is_test(path: &str) -> bool {
    path.to_lowercase()
        .split(['/', '.', '_', '-'])
        .any(|part| matches!(part, "test" | "tests" | "spec" | "specs"))
}

fn finish(desk: &Desk, board: &Board, check: Option<PlanPart>) -> Going<()> {
    let live = desk.live;
    let done = board.with(State::Done);
    if done.is_empty() {
        return Err(ApiError::new(ErrorCode::NotNow, "No part of the job was finished.").into());
    }
    live.set_state(JobState::Merging);
    let mut open = Vec::new();
    for state in [State::Failed, State::Skipped] {
        for part in board.with(state) {
            open.push(format!("Not done: {}.", part.title));
        }
    }
    let record = desk.record();
    let green = record.green;
    if let Some(check) = check {
        // One part alone was just checked, exactly as it is now.
        if done.len() > 1 {
            match desk.check(&check, &desk.draft, 1, &[], &record.tests()) {
                Ok(Some(review)) if !review.passed => open.push(format!(
                    "The last check found something:\n{}",
                    notes_text(&review.notes).trim_end()
                )),
                Ok(_) => {}
                Err(Halt::Stopped) => return Err(Halt::Stopped),
                // Each part was checked, so that is no reason to throw them away.
                Err(Halt::Failed(error)) => {
                    live.trouble(Some(CHECKER), &error, None);
                    open.push("The last check of everything together did not take place.".into());
                }
            }
        }
        if !live.is_stopped(CHECKER) {
            live.has_part(CHECKER, &check.id);
            live.is(CHECKER, AgentState::Done, "");
        }
    }
    if !desk.checks || live.is_stopped(CHECKER) {
        open.push("Not everything was checked by somebody else.".into());
    }
    if green == Some(false) {
        open.push(if record.red.names.is_empty() {
            "The tests do not all pass.".into()
        } else {
            let names = list(record.red.names.iter());
            format!("The tests do not all pass. These failed before already: {names}.")
        });
    }
    if record.unsure {
        open.push("Tests failed before and after the change, and their output does not say which. Look at them yourself before you accept.".into());
    }
    let plain: String = done
        .iter()
        .map(|part| {
            format!(
                "Done: {} ({}).\n",
                part.title,
                live.crew().name(&part.agent)
            )
        })
        .collect();
    let tests = match green {
        Some(true) => "All tests pass.\n",
        None => "No tests were run.\n",
        Some(false) => "",
    };
    let changes = made(&live.floors, &desk.draft)?.shown();
    // Without its tests everything is green, so nobody has to find this out alone.
    let gone: Vec<String> = changes
        .files
        .iter()
        .filter(|file| file.mark == GitMark::Deleted && is_test(&file.path))
        .map(|file| file.path.clone())
        .collect();
    if !gone.is_empty() {
        let names = list(gone.iter());
        open.push(format!(
            "Tests were taken away: {names}. Look at that before you accept."
        ));
    }
    let changes = as_text(&changes);
    let root = Root::new(&live.floors.folder(&desk.draft))?;
    let mut talk = Talk::new(live, LEAD, "summary", SUMMARY_PROMPT, Kit::Talk(root));
    let facts = format!(
        "The job:\n{}\n\n{plain}{tests}{}\n\nThe change:\n{}",
        live.job().text,
        open.join("\n"),
        as_data(talk.mark(), "changes", &changes)
    );
    let mut text = match talk.go(&facts, &|_, _| Ok(())) {
        Ok(Outcome::Said(text)) if !text.trim().is_empty() => text,
        Err(Halt::Stopped) => return Err(Halt::Stopped),
        // The work is there, also when nobody can write nicely about it.
        _ => format!("{plain}{tests}").trim_end().to_owned(),
    };
    // Told by the program, whatever the model made of it.
    if !open.is_empty() {
        text = format!("{text}\n\n{}", open.join("\n"));
    }
    live.breathe(LEAD)?;
    live.tell(None, EventBody::Summary { version: 1, text });
    live.is(LEAD, AgentState::Done, "");
    Ok(())
}
