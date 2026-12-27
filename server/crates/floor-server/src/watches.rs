//! Which projects are watched, and how the pages hear of it.

use crate::http::App;
use floor_core::wire::EventBody;
use floor_repo::{
    root::Root,
    watch::{News, Watch},
};
use std::sync::{Arc, Mutex, PoisonError};

/// Whoever opens more than this has forgotten about the first ones. They are watched again as soon as somebody looks at them.
const MOST: usize = 8;

/// Used last at the end.
#[derive(Default)]
pub struct Watches(Mutex<Vec<(String, Watch)>>);

impl Watches {
    fn all(&self) -> std::sync::MutexGuard<'_, Vec<(String, Watch)>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// From now on the pages hear when a file of this project changes, whoever changes it.
pub fn watch(app: &Arc<App>, id: &str, root: &Root) {
    let mut all = app.watches.all();
    if let Some(at) = all.iter().position(|(known, _)| known == id) {
        let known = all.remove(at);
        all.push(known);
        return;
    }
    let (server, project, folder) = (Arc::downgrade(app), id.to_owned(), root.dir().to_owned());
    let watch = Watch::new(root, move |news| {
        let Some(app) = server.upgrade() else { return };
        let seen = match news {
            News::Changed(seen) => seen,
            News::Blind(why) => return app.log.error("watch", why),
        };
        if seen.all || !seen.paths.is_empty() {
            app.events.say(EventBody::Disk {
                project: project.clone(),
                paths: seen.paths,
                all: seen.all,
            });
        }
        if !folder.exists() {
            // When it comes back it is another folder, which has to be watched anew.
            app.watches.all().retain(|(known, _)| *known != project);
        } else if seen.git
            && let Ok(about) = app.projects.now(&project)
        {
            app.events.say(EventBody::Project { project: about });
        }
    });
    if all.len() == MOST {
        all.remove(0);
    }
    all.push((id.into(), watch));
}
