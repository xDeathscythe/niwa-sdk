//! Reads content. Answers stay in the memory of the process until the webhook clears them.
use std::{collections::HashMap, sync::Arc, time::Duration};

use serde_json::{Value, json};
use tokio::{sync::RwLock, time::Instant};

use super::config::Config;

#[derive(Debug, thiserror::Error)]
pub enum LoadError {
    #[error("{0}")]
    Connection(#[from] reqwest::Error),
    #[error("{0} answered {1}")]
    Status(String, reqwest::StatusCode),
    #[error("unexpected answer: {0}")]
    Shape(#[from] serde_json::Error),
}

/// For articles with a future date: nothing is published at that moment, so no webhook comes.
const HOUR: Duration = Duration::from_secs(3600);

struct Answer {
    value: Arc<Value>,
    until: Instant,
    /// Comes from Sanity, so the webhook clears it.
    content: bool,
}

#[derive(Default)]
struct Cache {
    answers: HashMap<String, Answer>,
    /// Counts how often the webhook cleared the cache.
    cleared: u64,
}

pub struct Loader {
    pub http: reqwest::Client,
    config: Arc<Config>,
    cache: RwLock<Cache>,
}

/// GROQ writes null for a field without a value. Without these, `default` and templates need no special case.
fn without_nulls(value: Value) -> Value {
    match value {
        Value::Array(items) => items.into_iter().filter(|item| !item.is_null()).map(without_nulls).collect(),
        Value::Object(fields) => Value::Object(
            fields
                .into_iter()
                .filter(|(_, field)| !field.is_null())
                .map(|(name, field)| (name, without_nulls(field)))
                .collect(),
        ),
        other => other,
    }
}

pub async fn checked(answer: reqwest::Response) -> Result<reqwest::Response, LoadError> {
    let status = answer.status();
    if status.is_success() {
        return Ok(answer);
    }
    Err(LoadError::Status(answer.url().host_str().unwrap_or_default().to_owned(), status))
}

impl Loader {
    pub fn new(config: Arc<Config>) -> Result<Self, reqwest::Error> {
        // It fails only when another part of the program chose already, which is fine.
        #[expect(deprecated, reason = "without post-quantum keys, but it needs no long build of C code")]
        rustls::crypto::ring::default_provider().install_default().ok();
        let http = reqwest::Client::builder().timeout(Duration::from_secs(8)).build()?;
        Ok(Self { http, config, cache: RwLock::default() })
    }

    /// The one function that reads content. A preview neither reads nor fills the cache.
    pub async fn load(&self, query: &str, params: Value, draft: bool) -> Result<Arc<Value>, LoadError> {
        if draft {
            let version = &self.config.api_version;
            return self.ask(version, "drafts", query, &params).await.map(Arc::new);
        }
        let make = self.ask(&self.config.api_version, "published", query, &params);
        self.remember(format!("{query}{params}"), HOUR, true, make).await
    }

    pub async fn ask(&self, version: &str, perspective: &str, query: &str, params: &Value) -> Result<Value, LoadError> {
        let Config { api_host, dataset, read_token, .. } = &*self.config;
        let mut request = self
            .http
            .post(format!("{api_host}/v{version}/data/query/{dataset}"))
            .query(&[("perspective", perspective)])
            .json(&json!({ "query": query, "params": params }));
        if let Some(token) = read_token {
            request = request.bearer_auth(token);
        }
        let mut answer: Value = checked(request.send().await?).await?.json().await?;
        Ok(without_nulls(answer["result"].take()))
    }

    // kit:niwa
    /// JSON from another service, kept for some time.
    pub async fn fetch_json(&self, url: &str, time: Duration) -> Result<Arc<Value>, LoadError> {
        let make = async { Ok(checked(self.http.get(url).send().await?).await?.json().await?) };
        self.remember(url.to_owned(), time, false, make).await
    }

    // /kit:niwa
    async fn remember(
        &self,
        key: String,
        time: Duration,
        content: bool,
        make: impl Future<Output = Result<Value, LoadError>>,
    ) -> Result<Arc<Value>, LoadError> {
        let cleared = {
            let cache = self.cache.read().await;
            if let Some(answer) = cache.answers.get(&key).filter(|answer| answer.until > Instant::now()) {
                return Ok(answer.value.clone());
            }
            cache.cleared
        };
        let value = Arc::new(make.await?);
        let mut cache = self.cache.write().await;
        // Any visitor can ask for pages that do not exist, so "nothing" is not kept. An answer from before
        // the last publish is not kept either.
        if !value.is_null() && cache.cleared == cleared {
            let answer = Answer { value: value.clone(), until: Instant::now() + time, content };
            cache.answers.insert(key, answer);
        }
        Ok(value)
    }

    pub async fn clear_content(&self) {
        let mut cache = self.cache.write().await;
        cache.answers.retain(|_, answer| !answer.content);
        cache.cleared += 1;
    }
}
