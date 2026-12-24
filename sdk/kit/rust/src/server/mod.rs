//! What the site does with a request. Start with `route.rs`, then `pages.rs`.
pub mod config;
mod contact;
mod content;
mod files;
mod gate;
mod i18n;
mod image;
mod links;
mod load;
mod markdown;
// kit:niwa
mod niwa;
// /kit:niwa
mod pages;
mod preview;
mod rich_text;
mod route;
mod seo;
mod templates;
mod webhook;

use std::sync::Arc;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    middleware,
    routing::{get, post},
};
use minijinja::Environment;
use tower_http::compression::CompressionLayer;

use config::{Config, ConfigError};
use load::Loader;

/// What every request shares. One process holds it, the cache included.
pub struct App {
    pub config: Arc<Config>,
    pub loader: Loader,
    pub visitors: contact::Visitors,
    pub templates: Environment<'static>,
}

#[derive(Debug, thiserror::Error)]
pub enum StartError {
    #[error(transparent)]
    Config(#[from] ConfigError),
    #[error(".env cannot be read: {0}")]
    Env(#[from] dotenvy::Error),
    #[error("The server could not start: {0}")]
    Listen(#[from] std::io::Error),
    #[error("The HTTP client could not start: {0}")]
    Client(#[from] reqwest::Error),
    #[error("The templates could not start: {0}")]
    Templates(#[from] minijinja::Error),
}

impl App {
    pub fn new(config: Config) -> Result<Self, StartError> {
        let config = Arc::new(config);
        Ok(Self {
            loader: Loader::new(config.clone())?,
            visitors: contact::Visitors::default(),
            templates: templates::environment(config.clone())?,
            config,
        })
    }
}

pub fn router(app: Arc<App>) -> Router {
    Router::new()
        .route("/api/contact", post(contact::contact).layer(DefaultBodyLimit::max(contact::MAX_BYTES)))
        .route("/api/revalidate", post(webhook::revalidate))
        .route("/api/draft/enable", get(preview::enable))
        .route("/api/draft/disable", get(preview::disable).post(preview::disable))
        .fallback(get(pages::answer))
        .layer(middleware::from_fn_with_state(app.clone(), gate::guard))
        .layer(CompressionLayer::new())
        .with_state(app)
}
