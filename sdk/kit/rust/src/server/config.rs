//! Settings from the environment, languages and queries from sanity/export.json, words from src/i18n.
use std::{collections::HashMap, fs, io};

use icu::locale::Locale;
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Deserialize;
use url::Url;

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("{0} is missing. Start the server in the folder of the project, after \"npm run build\". {1}")]
    File(String, io::Error),
    #[error("{0} is not valid: {1}")]
    Json(String, serde_json::Error),
    #[error("{0} is not a valid language")]
    Language(String),
    #[error("SITE_URL is not an address: {0}")]
    Origin(#[from] url::ParseError),
    #[error(
        "No Sanity project yet. Connect one with \"npm run setup\", or see the example content with \"npm run dev\"."
    )]
    Project,
}

#[derive(Deserialize)]
pub struct Language {
    pub id: String,
    pub title: String,
    /// For link previews, for example `en_US`.
    pub locale: String,
    #[serde(default)]
    pub draft: bool,
    // kit:niwa
    /// The text between two prices.
    pub range: String,
    // /kit:niwa
}

#[derive(Deserialize)]
pub struct Queries {
    pub page: String,
    pub site: String,
    pub inventory: String,
    pub redirects: String,
}

/// Made by `npm run export` from the TypeScript files in sanity/.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Export {
    api_version: String,
    default_language: String,
    languages: Vec<Language>,
    queries: Queries,
}

pub struct Mail {
    pub key: String,
    pub from: String,
    pub to: String,
}

// kit:niwa
pub struct Niwa {
    pub store: String,
    pub base: String,
}

// /kit:niwa
pub type Words = HashMap<String, String>;

pub struct Config {
    /// None shows the example content that `npm run dev` serves.
    pub project_id: Option<String>,
    pub dataset: String,
    pub api_host: String,
    pub api_version: String,
    pub read_token: Option<String>,
    pub write_token: Option<String>,
    pub webhook_secret: Option<String>,
    /// Public address of the site, without a slash at the end.
    pub origin: String,
    pub password: Option<String>,
    pub mail: Option<Mail>,
    pub turnstile_key: Option<String>,
    pub turnstile_secret: Option<String>,
    // kit:niwa
    pub niwa: Option<Niwa>,
    // /kit:niwa
    /// `npm run dev` sets it.
    pub dev: bool,
    pub default_language: String,
    pub languages: Vec<Language>,
    pub locales: HashMap<String, Locale>,
    pub queries: Queries,
    words: HashMap<String, Words>,
}

fn read_json<T: for<'a> Deserialize<'a>>(file: &str) -> Result<T, ConfigError> {
    let text = fs::read_to_string(file).map_err(|error| ConfigError::File(file.into(), error))?;
    serde_json::from_str(&text).map_err(|error| ConfigError::Json(file.into(), error))
}

/// The characters that `encodeURI` in JavaScript changes.
const URI: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b';')
    .remove(b'/')
    .remove(b'?')
    .remove(b':')
    .remove(b'@')
    .remove(b'&')
    .remove(b'=')
    .remove(b'+')
    .remove(b'$')
    .remove(b',')
    .remove(b'#')
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'!')
    .remove(b'~')
    .remove(b'*')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')');

pub fn encode_uri(text: &str) -> String {
    utf8_percent_encode(text, URI).to_string()
}

impl Config {
    pub fn read(setting: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let get = |name: &str| setting(name).filter(|value| !value.is_empty());
        let project_id = get("SANITY_PROJECT_ID");
        let api_host = match (get("SANITY_API_HOST"), &project_id) {
            (Some(host), _) => host,
            (None, Some(project)) => format!("https://{project}.api.sanity.io"),
            (None, None) => return Err(ConfigError::Project),
        };
        let export: Export = read_json("sanity/export.json")?;
        let mut words = HashMap::new();
        let mut locales = HashMap::new();
        for Language { id, .. } in &export.languages {
            words.insert(id.clone(), read_json(&format!("src/i18n/{id}.json"))?);
            let locale = id.parse().map_err(|_| ConfigError::Language(id.clone()))?;
            locales.insert(id.clone(), locale);
        }
        let site = get("SITE_URL").unwrap_or_else(|| "http://localhost:3000".into());
        let mail = |key| Some(Mail { key, from: get("CONTACT_FROM")?, to: get("CONTACT_TO")? });
        Ok(Self {
            project_id,
            dataset: get("SANITY_DATASET").unwrap_or_else(|| "production".into()),
            api_host,
            api_version: export.api_version,
            read_token: get("SANITY_READ_TOKEN"),
            write_token: get("SANITY_WRITE_TOKEN"),
            webhook_secret: get("SANITY_WEBHOOK_SECRET"),
            origin: Url::parse(&site)?.origin().ascii_serialization(),
            password: get("SITE_PASSWORD"),
            mail: get("RESEND_API_KEY").and_then(mail),
            turnstile_key: get("TURNSTILE_SITE_KEY"),
            turnstile_secret: get("TURNSTILE_SECRET_KEY"),
            // kit:niwa
            niwa: get("NIWA_STORE").map(|store| Niwa {
                store,
                base: get("NIWA_BASE").unwrap_or_else(|| "https://hub.niwachat.com".into()),
            }),
            // /kit:niwa
            dev: get("SITE_DEV").is_some(),
            default_language: export.default_language,
            languages: export.languages,
            locales,
            queries: export.queries,
            words,
        })
    }

    pub fn absolute(&self, path: &str) -> String {
        if path == "/" { self.origin.clone() } else { format!("{}{}", self.origin, encode_uri(path)) }
    }

    /// The full address of a link or a file.
    pub fn full(&self, href: &str) -> String {
        Url::parse(&self.origin).and_then(|origin| origin.join(href)).map_or_else(|_| href.to_owned(), String::from)
    }

    /// Password-protected copies stay out of search engines.
    pub fn indexable(&self) -> bool {
        self.password.is_none()
    }

    /// The languages that visitors and search engines find.
    pub fn public_languages(&self) -> impl Iterator<Item = &Language> {
        self.languages.iter().filter(|language| !language.draft)
    }

    pub fn has_language(&self, id: &str) -> bool {
        self.languages.iter().any(|language| language.id == id)
    }

    pub fn home_path(&self, language: &str) -> String {
        if language == self.default_language { "/".into() } else { format!("/{language}") }
    }

    /// The language of a public address.
    pub fn language_of<'a>(&'a self, path: &'a str) -> &'a str {
        match path.split('/').nth(1) {
            Some(first) if self.has_language(first) => first,
            _ => &self.default_language,
        }
    }

    /// Words of the interface. Every language has the same keys as en.json.
    pub fn words(&self, language: &str) -> &Words {
        self.words.get(language).unwrap_or_else(|| &self.words[&self.default_language])
    }

    pub fn word<'a>(&'a self, language: &str, key: &'a str) -> &'a str {
        self.words(language).get(key).map_or(key, String::as_str)
    }
}

#[cfg(test)]
pub fn test_config(settings: &[(&str, &str)]) -> Config {
    Config::read(|name| {
        settings
            .iter()
            .chain(&[("SANITY_PROJECT_ID", "testproj")])
            .find(|(key, _)| *key == name)
            .map(|(_, value)| (*value).to_owned())
    })
    .expect("npm run export makes sanity/export.json")
}
