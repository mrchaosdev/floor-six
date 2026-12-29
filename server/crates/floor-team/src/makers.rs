//! Who thinks for the team: the maker there is a key for, the address of the person, or both. Every question goes to the
//! one that has the model it asks for.

use crate::live::{Models, lock};
use floor_core::{
    cost::rate_of,
    problem::Result,
    wire::{ApiError, ErrorCode, Model, OwnModel},
};
use floor_model::{Count, Hear, Maker, Question, Reply};
use futures_util::future::BoxFuture;
use std::sync::{Arc, Mutex};

#[derive(Default)]
struct Board {
    usual: Option<Arc<dyn Maker>>,
    own: Option<(Arc<dyn Maker>, Vec<OwnModel>)>,
}

/// Whoever there is at the moment. A key may come or go while a job rests.
pub struct Makers {
    usual: Models,
    board: Mutex<Board>,
}

impl Makers {
    /// `usual` are the models of the maker that is not the address of the person.
    pub fn new(usual: Models) -> Self {
        Self {
            usual,
            board: Mutex::default(),
        }
    }

    pub fn set_usual(&self, maker: Option<Arc<dyn Maker>>) {
        lock(&self.board).usual = maker;
    }

    /// An address without a model is of no use, so that is the same as none.
    pub fn set_own(&self, own: Option<(Arc<dyn Maker>, Vec<OwnModel>)>) {
        lock(&self.board).own = own.filter(|(_, models)| !models.is_empty());
    }

    /// Every model that can be chosen. The names of the person come first: they typed them, so they mean those.
    pub fn choices(&self) -> Vec<Model> {
        let board = lock(&self.board);
        let own = board.own.iter().flat_map(|(maker, models)| {
            models.iter().map(|one| Model {
                name: one.name.clone(),
                maker: maker.name().into(),
                price: one.price.clone(),
            })
        });
        let mut all: Vec<Model> = own.collect();
        if board.usual.is_some() || all.is_empty() {
            let maker = board.usual.as_ref().map_or("claude", |maker| maker.name());
            for name in self.usual.all() {
                if !all.iter().any(|one| one.name == name) {
                    all.push(Model {
                        price: rate_of(&name),
                        maker: maker.into(),
                        name,
                    });
                }
            }
        }
        all
    }

    /// Who gets which model when nobody chose one.
    pub fn roles(&self) -> Models {
        let board = lock(&self.board);
        match &board.own {
            Some((_, models)) if board.usual.is_none() => {
                let name = || models.first().map(|one| one.name.clone());
                Models {
                    lead: name().unwrap_or_default(),
                    coder: name().unwrap_or_default(),
                    checker: name().unwrap_or_default(),
                }
            }
            _ => self.usual.clone(),
        }
    }

    /// Whether there is anybody to ask.
    pub fn any(&self) -> Result<()> {
        let board = lock(&self.board);
        if board.usual.is_none() && board.own.is_none() {
            return Err(ApiError::new(
                ErrorCode::BadKey,
                "No model is connected yet. Connect one in the settings.",
            ));
        }
        Ok(())
    }

    pub fn of(&self, model: &str) -> Result<Arc<dyn Maker>> {
        self.any()?;
        let board = lock(&self.board);
        if let Some((maker, models)) = &board.own
            && models.iter().any(|one| one.name == model)
        {
            return Ok(maker.clone());
        }
        board.usual.clone().ok_or_else(|| {
            ApiError::new(
                ErrorCode::BadKey,
                "The maker of this model is not connected. Connect it again in the settings.",
            )
            .with(model)
        })
    }
}

impl Maker for Makers {
    fn name(&self) -> &str {
        "whoever is connected"
    }

    fn ask<'a>(&'a self, question: &'a Question, hear: Hear<'a>) -> BoxFuture<'a, Result<Reply>> {
        Box::pin(async move { self.of(&question.model)?.ask(question, hear).await })
    }

    fn price(&self, model: &str, count: &Count) -> Option<f64> {
        self.of(model).ok()?.price(model, count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use floor_core::wire::Price;
    use floor_model::{claude::Claude, openai::OpenAi};

    fn own(names: &[&str]) -> Option<(Arc<dyn Maker>, Vec<OwnModel>)> {
        let models: Vec<OwnModel> = names
            .iter()
            .map(|name| OwnModel {
                name: (*name).into(),
                price: Some(Price {
                    input: 1.0,
                    output: 2.0,
                    cached: 0.0,
                }),
            })
            .collect();
        let maker = OpenAi::at("own", "https://example.com/v1", "k").unwrap();
        Some((Arc::new(maker.with_prices(models.clone())), models))
    }

    fn names(makers: &Makers) -> Vec<String> {
        makers.choices().into_iter().map(|one| one.name).collect()
    }

    #[test]
    fn every_question_goes_to_whoever_has_the_model() {
        let makers = Makers::new(Models::claude());
        // Nobody yet: the team can be looked at, but not set to work.
        assert_eq!(names(&makers).len(), 4);
        assert!(makers.any().is_err());

        makers.set_own(own(&["glm-5.3", "small"]));
        assert_eq!(names(&makers), ["glm-5.3", "small"]);
        assert_eq!(makers.roles().checker, "glm-5.3");
        assert_eq!(makers.of("small").unwrap().name(), "own");
        assert!(makers.of("claude-opus-5-6").is_err());

        makers.set_usual(Some(Arc::new(Claude::new("k").unwrap())));
        assert_eq!(names(&makers).len(), 6);
        assert_eq!(makers.roles().lead, "claude-opus-5-6");
        assert_eq!(makers.of("claude-opus-5-6").unwrap().name(), "claude");
        // The price is that of the address, never the one of a list with the same name.
        let count = Count {
            input: 1_000_000,
            ..Count::default()
        };
        assert_eq!(makers.price("glm-5.3", &count), Some(1.0));

        makers.set_own(own(&[]));
        assert_eq!(names(&makers).len(), 4);
    }
}
