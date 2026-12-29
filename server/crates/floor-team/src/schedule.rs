//! Who may begin now. It only counts, and starts nothing itself.

use floor_core::wire::PlanPart;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum State {
    Waiting,
    Busy,
    Done,
    Failed,
    /// Never began, because something it needs failed.
    Skipped,
}

pub struct Board {
    /// Agents at work at the same time.
    most: usize,
    parts: Vec<PlanPart>,
    states: Vec<State>,
}

impl Board {
    /// `done` are parts that were finished before a restart.
    pub fn new(parts: Vec<PlanPart>, done: &[String], most: usize) -> Self {
        let states = parts
            .iter()
            .map(|part| {
                if done.contains(&part.id) {
                    State::Done
                } else {
                    State::Waiting
                }
            })
            .collect();
        Self {
            most,
            parts,
            states,
        }
    }

    fn state(&self, id: &str) -> Option<State> {
        let at = self.parts.iter().position(|part| part.id == id)?;
        self.states.get(at).copied()
    }

    /// The parts that begin now. They count as busy from here on. An agent does one at a time.
    pub fn next(&mut self) -> Vec<PlanPart> {
        let mut begin = Vec::new();
        for at in 0..self.parts.len() {
            let part = &self.parts[at];
            let busy = |other: usize| self.states[other] == State::Busy;
            let count = (0..self.parts.len()).filter(|other| busy(*other)).count();
            let taken = (0..self.parts.len())
                .any(|other| busy(other) && self.parts[other].agent == part.agent);
            let ready = part
                .after
                .iter()
                .all(|id| self.state(id).is_none_or(|state| state == State::Done));
            if self.states[at] == State::Waiting && ready && !taken && count < self.most {
                begin.push(part.clone());
                self.states[at] = State::Busy;
            }
        }
        begin
    }

    /// Gives back the parts that can never begin now.
    pub fn over(&mut self, id: &str, good: bool) -> Vec<PlanPart> {
        for (part, state) in self.parts.iter().zip(&mut self.states) {
            if part.id == id {
                *state = if good { State::Done } else { State::Failed };
            }
        }
        let mut skipped = Vec::new();
        loop {
            let lost = (0..self.parts.len()).find(|at| {
                self.states[*at] == State::Waiting
                    && self.parts[*at]
                        .after
                        .iter()
                        .any(|id| matches!(self.state(id), Some(State::Failed | State::Skipped)))
            });
            let Some(at) = lost else { return skipped };
            self.states[at] = State::Skipped;
            skipped.push(self.parts[at].clone());
        }
    }

    pub fn with(&self, wanted: State) -> Vec<&PlanPart> {
        self.parts
            .iter()
            .zip(&self.states)
            .filter(|(_, state)| **state == wanted)
            .map(|(part, _)| part)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(id: &str, agent: &str, after: &[&str]) -> PlanPart {
        PlanPart {
            id: id.into(),
            title: id.into(),
            brief: String::new(),
            agent: agent.into(),
            files: Vec::new(),
            after: after.iter().map(ToString::to_string).collect(),
            done: String::new(),
            estimate: None,
        }
    }

    fn ids(parts: Vec<PlanPart>) -> String {
        parts.into_iter().map(|part| part.id).collect()
    }

    #[test]
    fn parts_begin_in_order_and_never_too_many() {
        let parts = vec![
            part("a", "teo", &[]),
            part("b", "tun", &[]),
            part("c", "teo", &[]),
            part("d", "ti", &["a", "b"]),
            part("e", "x", &[]),
            part("f", "y", &[]),
        ];
        let mut board = Board::new(parts, &[], 3);
        assert_eq!(ids(board.next()), "abe");
        assert_eq!(ids(board.next()), "");
        board.over("a", true);
        assert_eq!(ids(board.next()), "c");
        board.over("b", true);
        assert_eq!(ids(board.next()), "d");
        board.over("e", true);
        assert_eq!(ids(board.next()), "f");
    }

    #[test]
    fn with_a_pace_of_one_they_take_turns() {
        let parts = vec![part("a", "teo", &[]), part("b", "tun", &[])];
        let mut board = Board::new(parts, &[], 1);
        assert_eq!(ids(board.next()), "a");
        assert_eq!(ids(board.next()), "");
        board.over("a", true);
        assert_eq!(ids(board.next()), "b");
    }

    #[test]
    fn a_failure_stops_only_what_waits_for_it() {
        let parts = vec![
            part("a", "teo", &[]),
            part("b", "tun", &[]),
            part("c", "ti", &["a"]),
            part("d", "ti", &["c"]),
            part("e", "ti", &["b"]),
        ];
        let mut board = Board::new(parts, &[], 3);
        assert_eq!(ids(board.next()), "ab");
        assert_eq!(ids(board.over("a", false)), "cd");
        assert_eq!(ids(board.over("b", true)), "");
        assert_eq!(ids(board.next()), "e");
        board.over("e", true);
        assert_eq!(ids(board.next()), "");
        assert_eq!(board.with(State::Done).len(), 2);
        assert_eq!(board.with(State::Skipped).len(), 2);
    }

    #[test]
    fn what_was_done_before_is_not_done_again() {
        let parts = vec![part("a", "teo", &[]), part("b", "teo", &["a"])];
        let mut board = Board::new(parts, &["a".into()], 3);
        assert_eq!(ids(board.next()), "b");
    }
}
