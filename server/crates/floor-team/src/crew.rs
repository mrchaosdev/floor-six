//! The team as the person set it up: who is in it, which model everybody thinks with, and which skills they carry. A
//! skill is a text that goes behind the usual words of whoever carries it. Without one, nobody hears of skills.

use crate::{
    live::{CHECKER, CODERS, LEAD, Models, name_of},
    makers::Makers,
};
use floor_core::{
    problem::Result,
    wire::{ApiError, Crew, ErrorCode, Mate, Model, PutCrew, Role, Skill, SkillFrom},
};
use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::Arc,
};

const FILE: &str = "crew.json";
const WORDS: &str = include_str!("../prompts/skills.md");
/// Of one skill, in bytes. It is sent along with every question.
const LONGEST: usize = 40_000;
const MOST_SKILLS: usize = 50;
const MOST_CODERS: usize = 6;
/// Longer than this and a name no longer fits over a head.
const LONGEST_NAME: usize = 12;
/// What the models of Claude are called here. All of them have a price in `floor-core`.
pub const CLAUDE: &[&str] = &[
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5-6",
    "claude-fable-5-2",
];

fn wrong(why: impl Into<String>) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, why)
}

/// Goes into names of folders, so it is short and plain.
fn plain(id: &str) -> bool {
    let good = |one: u8| one.is_ascii_lowercase() || one.is_ascii_digit() || one == b'-';
    !id.is_empty() && id.len() <= 40 && id.bytes().all(good)
}

/// The value of `name:` or `description:` in the lines at the top, and what stands under them.
fn parts(text: &str) -> (Vec<(&str, &str)>, &str) {
    let text = text.trim_start_matches('\u{feff}');
    let whole = (Vec::new(), text.trim());
    let Some(rest) = text
        .strip_prefix("---")
        .filter(|rest| rest.starts_with(['\n', '\r']))
    else {
        return whole;
    };
    let (mut at, mut top) = (0, Vec::new());
    for line in rest.split_inclusive('\n') {
        at += line.len();
        if line.trim_end() == "---" {
            return (top, rest[at..].trim());
        }
        if let Some((name, value)) = line.split_once(':') {
            top.push((name.trim(), value.trim().trim_matches(['"', '\''])));
        }
    }
    whole
}

/// The skills that the person has for other programs, in folders with a `SKILL.md`. Only their words are used, and one
/// that cannot be used is left out.
fn found(home: &Path) -> Vec<Skill> {
    let Ok(all) = fs::read_dir(home) else {
        return Vec::new();
    };
    let mut found: Vec<Skill> = all
        .flatten()
        .filter_map(|one| {
            let folder = one.file_name().into_string().ok()?;
            let file = one.path().join("SKILL.md");
            if fs::metadata(&file).ok()?.len() > LONGEST as u64 {
                return None;
            }
            let text = fs::read_to_string(file).ok()?;
            let (top, body) = parts(&text);
            let top = |name: &str| {
                top.iter()
                    .find(|(one, _)| *one == name)
                    .map(|(_, value)| *value)
            };
            (!body.is_empty()).then(|| Skill {
                id: format!("home/{folder}"),
                name: top("name").unwrap_or(&folder).to_owned(),
                about: top("description").unwrap_or_default().to_owned(),
                text: body.to_owned(),
                from: SkillFrom::Home,
            })
        })
        .collect();
    found.sort_by(|a, b| a.name.cmp(&b.name));
    found
}

fn role_of(id: &str) -> Role {
    match id {
        LEAD => Role::Lead,
        CHECKER => Role::Checker,
        _ => Role::Coder,
    }
}

/// Who is there when nobody changed anything.
fn usual(models: &Models) -> Vec<Mate> {
    let ids = [LEAD].into_iter().chain(CODERS.iter().map(|(id, _)| *id));
    ids.chain([CHECKER])
        .map(|id| Mate {
            id: id.into(),
            name: name_of(id).into(),
            role: role_of(id),
            model: models.of(&role_of(id)).into(),
            skills: Vec::new(),
        })
        .collect()
}

fn check(wanted: &PutCrew, known: &HashSet<String>, models: &[Model]) -> Result<()> {
    let of = |role: Role| {
        wanted
            .mates
            .iter()
            .filter(move |mate| mate.role == role)
            .count()
    };
    if of(Role::Lead) != 1 || of(Role::Checker) != 1 {
        return Err(wrong("A team has one lead and one checker."));
    }
    if !(1..=MOST_CODERS).contains(&of(Role::Coder)) || of(Role::Scout) > 0 {
        return Err(wrong("A team has one to six who write code."));
    }
    let (mut ids, mut names) = (HashSet::new(), HashSet::new());
    for mate in &wanted.mates {
        // `you` and `draft` mean somebody else.
        if !plain(&mate.id) || ["you", "draft"].contains(&mate.id.as_str()) || !ids.insert(&mate.id)
        {
            return Err(wrong(format!(
                "{:?} cannot be the id of an agent.",
                mate.id
            )));
        }
        if mate.role != role_of(&mate.id) {
            return Err(wrong(format!("{} has another role.", mate.id)));
        }
        let name = mate.name.trim();
        if name.is_empty()
            || name.chars().count() > LONGEST_NAME
            || name.chars().any(char::is_control)
            || !names.insert(name.to_lowercase())
        {
            return Err(wrong(format!(
                "{:?} cannot be a name, or is one already.",
                mate.name
            )));
        }
        if !models.iter().any(|one| one.name == mate.model) {
            return Err(wrong(format!("There is no model {:?} here.", mate.model)));
        }
        let mut worn = HashSet::new();
        for skill in &mate.skills {
            if !known.contains(skill) || !worn.insert(skill) {
                return Err(wrong(format!(
                    "There is no skill {skill:?}, or it is there twice."
                )));
            }
        }
    }
    Ok(())
}

fn check_skills(skills: &[Skill]) -> Result<()> {
    let mut ids = HashSet::new();
    for skill in skills {
        if !plain(&skill.id) || !ids.insert(&skill.id) {
            return Err(wrong(format!(
                "{:?} cannot be the id of a skill.",
                skill.id
            )));
        }
        if skill.name.trim().is_empty() || skill.name.len() > 200 || skill.about.len() > 2000 {
            return Err(wrong("A skill needs a name, and not too long a one."));
        }
        if skill.text.trim().is_empty() || skill.text.len() > LONGEST {
            return Err(wrong("A skill needs some words, and not too many."));
        }
    }
    if skills.len() > MOST_SKILLS {
        return Err(wrong("That are too many skills."));
    }
    Ok(())
}

fn write(file: &Path, crew: &PutCrew) -> Result<()> {
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)?;
    }
    // Never half a team, whenever the program ends.
    let new = file.with_extension("new");
    fs::write(
        &new,
        serde_json::to_vec_pretty(crew).map_err(io::Error::other)?,
    )?;
    floor_repo::write::rename(&new, file)?;
    Ok(())
}

fn load(file: &Path) -> Result<Option<PutCrew>> {
    match fs::read(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        text => serde_json::from_slice(&text?)
            .map(Some)
            .map_err(|error| wrong("The team cannot be read.").with(error)),
    }
}

/// Where the team is kept, and what it can choose from.
pub struct Barracks {
    file: PathBuf,
    makers: Arc<Makers>,
    /// The folder with the skills of the person, when there is one.
    home: Option<PathBuf>,
}

impl Barracks {
    pub fn new(data: &Path, makers: Arc<Makers>) -> Self {
        Self {
            file: data.join(FILE),
            makers,
            home: None,
        }
    }

    pub fn with_home(&mut self, home: PathBuf) {
        self.home = Some(home);
    }

    pub fn now(&self) -> Result<Crew> {
        let kept = load(&self.file)?;
        let (models, roles) = (self.makers.choices(), self.makers.roles());
        let (mut mates, mut skills) = kept.map_or_else(
            || (usual(&roles), Vec::new()),
            |kept| (kept.mates, kept.skills),
        );
        for mate in &mut mates {
            // Of a maker that is not connected now. What was chosen stays kept, for when it is again.
            if !models.iter().any(|one| one.name == mate.model) {
                mate.model = roles.of(&mate.role).into();
            }
        }
        skills.extend(self.home.as_deref().map(found).unwrap_or_default());
        Ok(Crew {
            mates,
            skills,
            models,
        })
    }

    /// Skills from the folder of the person are only read, so what comes along of them is not kept.
    pub fn put(&self, mut wanted: PutCrew) -> Result<Crew> {
        wanted.skills.retain(|skill| skill.from == SkillFrom::Own);
        check_skills(&wanted.skills)?;
        let theirs = self.home.as_deref().map(found).unwrap_or_default();
        let known = wanted
            .skills
            .iter()
            .chain(&theirs)
            .map(|one| one.id.clone());
        check(&wanted, &known.collect(), &self.makers.choices())?;
        for mate in &mut wanted.mates {
            mate.name = mate.name.trim().into();
        }
        write(&self.file, &wanted)?;
        self.now()
    }

    /// The team for a job. A skill that is gone is an error: the person counts on it.
    pub fn ready(&self) -> Result<Squad> {
        let Crew {
            mates, mut skills, ..
        } = self.now()?;
        for mate in &mates {
            if let Some(gone) = mate
                .skills
                .iter()
                .find(|id| !skills.iter().any(|one| one.id == **id))
            {
                let why = format!("The skill {gone} of {} is not there any more.", mate.name);
                return Err(wrong(why));
            }
        }
        // What nobody carries has nothing to do with a job.
        skills.retain(|skill| mates.iter().any(|mate| mate.skills.contains(&skill.id)));
        Ok(Squad(PutCrew { mates, skills }))
    }
}

/// The team of one job, with the words of its skills. It stays as it is, whatever is changed afterwards.
#[derive(Debug, Clone)]
pub struct Squad(PutCrew);

impl Squad {
    pub fn keep(&self, folder: &Path) -> Result<()> {
        write(&folder.join(FILE), &self.0)
    }

    /// Nothing for a job from before there were teams.
    pub fn kept(folder: &Path) -> Result<Option<Self>> {
        Ok(load(&folder.join(FILE))?.map(Self))
    }

    fn mate(&self, id: &str) -> Option<&Mate> {
        self.0.mates.iter().find(|mate| mate.id == id)
    }

    pub fn has(&self, id: &str) -> bool {
        self.mate(id).is_some()
    }

    pub fn coders(&self) -> Vec<String> {
        let coders = self.0.mates.iter().filter(|mate| mate.role == Role::Coder);
        coders.map(|mate| mate.id.clone()).collect()
    }

    pub fn name(&self, id: &str) -> String {
        self.mate(id)
            .map_or_else(|| name_of(id).into(), |mate| mate.name.clone())
    }

    pub fn model(&self, id: &str) -> Option<String> {
        self.mate(id).map(|mate| mate.model.clone())
    }

    fn worn(&self, id: &str) -> Vec<&Skill> {
        let ids = self
            .mate(id)
            .map(|mate| mate.skills.as_slice())
            .unwrap_or_default();
        ids.iter()
            .filter_map(|id| self.0.skills.iter().find(|skill| skill.id == *id))
            .collect()
    }

    pub fn skills(&self, id: &str) -> Vec<String> {
        self.worn(id)
            .iter()
            .map(|skill| skill.name.clone())
            .collect()
    }

    /// What goes behind the usual words for this agent. The page shows the same in `src/dev/crew.ts`.
    pub fn words(&self, id: &str) -> String {
        let texts: Vec<_> = self
            .worn(id)
            .iter()
            .map(|skill| skill.text.trim())
            .collect();
        if texts.is_empty() {
            return String::new();
        }
        format!("\n{WORDS}\n{}\n", texts.join("\n\n---\n\n"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn barracks(all: &TempDir) -> Barracks {
        let mut barracks = Barracks::new(all.path(), Arc::new(Makers::new(Models::claude())));
        barracks.with_home(all.path().join("home"));
        barracks
    }

    fn put(crew: Crew) -> PutCrew {
        PutCrew {
            mates: crew.mates,
            skills: crew.skills,
        }
    }

    fn skill(id: &str, text: &str) -> Skill {
        Skill {
            id: id.into(),
            name: id.into(),
            about: String::new(),
            text: text.into(),
            from: SkillFrom::Own,
        }
    }

    fn theirs(all: &TempDir, name: &str, text: &str) {
        let folder = all.path().join("home").join(name);
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("SKILL.md"), text).unwrap();
    }

    #[test]
    fn a_skill_goes_to_whoever_carries_it_and_nobody_else() {
        let all = tempfile::tempdir().unwrap();
        theirs(
            &all,
            "names",
            "---\r\nname: Names\r\ndescription: \"How: to\"\r\n---\r\n# Names\r\nSay what it is.",
        );
        theirs(&all, "empty", "---\nname: x\n---\n");
        let barracks = barracks(&all);
        let mut wanted = put(barracks.now().unwrap());
        assert_eq!(wanted.skills.len(), 1);
        assert_eq!(
            (
                wanted.skills[0].name.as_str(),
                wanted.skills[0].about.as_str()
            ),
            ("Names", "How: to")
        );
        assert_eq!(barracks.ready().unwrap().words("teo"), "");
        wanted.skills.push(skill("small", "Change little."));
        wanted.mates[1].skills = vec!["small".into(), "home/names".into()];
        wanted.mates[1].model = "claude-opus-5-6".into();
        barracks.put(wanted).unwrap();
        let squad = barracks.ready().unwrap();
        assert!(
            squad
                .words("teo")
                .ends_with("Change little.\n\n---\n\n# Names\r\nSay what it is.\n")
        );
        assert_eq!(squad.skills("teo"), ["small", "Names"]);
        assert_eq!(squad.model("teo").unwrap(), "claude-opus-5-6");
        assert_eq!(squad.words("tun"), "");
        // A job keeps what it began with.
        squad.keep(all.path()).unwrap();
        fs::remove_dir_all(all.path().join("home")).unwrap();
        assert!(
            Squad::kept(all.path())
                .unwrap()
                .unwrap()
                .words("teo")
                .contains("Say what it is.")
        );
    }

    #[test]
    fn a_skill_that_is_gone_is_an_error_for_a_job() {
        let all = tempfile::tempdir().unwrap();
        theirs(&all, "names", "Say what it is.");
        let barracks = barracks(&all);
        let mut wanted = put(barracks.now().unwrap());
        wanted.mates[1].skills = vec!["home/names".into()];
        barracks.put(wanted).unwrap();
        fs::remove_dir_all(all.path().join("home")).unwrap();
        assert!(barracks.now().is_ok() && barracks.ready().is_err());
    }

    #[test]
    fn somebody_can_join_and_a_team_that_cannot_work_is_refused() {
        let all = tempfile::tempdir().unwrap();
        let barracks = barracks(&all);
        let good = put(barracks.now().unwrap());
        let mut more = good.clone();
        let mut new = more.mates[1].clone();
        (new.id, new.name) = ("moi-1".into(), " Mít ".into());
        more.mates.push(new);
        barracks.put(more).unwrap();
        let squad = barracks.ready().unwrap();
        assert_eq!(squad.coders(), ["teo", "tun", "ti", "moi-1"]);
        assert_eq!(squad.name("moi-1"), "Mít");
        type Spoil = fn(&mut PutCrew);
        let spoils: [Spoil; 9] = [
            |crew| drop(crew.mates.remove(0)),
            |crew| crew.mates.retain(|mate| mate.role != Role::Coder),
            |crew| crew.mates[1].id = "../x".into(),
            |crew| crew.mates[1].id = "tun".into(),
            |crew| crew.mates[1].name = "tủn".into(),
            |crew| crew.mates[1].name = "x".repeat(LONGEST_NAME + 1),
            |crew| crew.mates[1].model = "gpt".into(),
            |crew| crew.mates[1].skills = vec!["nothing".into()],
            |crew| crew.skills.push(skill("long", &"x".repeat(LONGEST + 1))),
        ];
        for (n, spoil) in spoils.iter().enumerate() {
            let mut bad = good.clone();
            spoil(&mut bad);
            assert!(barracks.put(bad).is_err(), "{n}");
        }
        assert_eq!(barracks.ready().unwrap().coders().len(), 4);
    }

    #[test]
    fn every_model_that_can_be_chosen_has_a_price() {
        for model in CLAUDE {
            assert!(
                floor_model::Count::default().price(model).is_some(),
                "{model}"
            );
        }
    }
}
