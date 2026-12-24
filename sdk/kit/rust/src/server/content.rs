//! What the queries return, and the questions the site asks. The full list of fields is in sanity/types.ts.
use std::{ops::Deref, sync::Arc};

use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Value, json};

use super::{
    config::{Config, encode_uri},
    load::{LoadError, Loader},
};

/// The fields that the server reads, and `raw` with every field for the templates.
pub struct Content<T> {
    fields: T,
    pub raw: Arc<Value>,
}

impl<T> Deref for Content<T> {
    type Target = T;
    fn deref(&self) -> &T {
        &self.fields
    }
}

impl<T: DeserializeOwned> Content<T> {
    pub fn new(raw: Arc<Value>) -> Result<Self, serde_json::Error> {
        Ok(Self { fields: T::deserialize(&*raw)?, raw })
    }
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Link {
    pub label: String,
    pub kind: String,
    pub path: Option<String>,
    pub anchor: Option<String>,
    pub url: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub file: Option<String>,
    #[serde(rename = "newTab")]
    pub new_tab: bool,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Crop {
    pub top: f64,
    pub bottom: f64,
    pub left: f64,
    pub right: f64,
}

#[derive(Deserialize)]
pub struct Hotspot {
    pub x: f64,
    pub y: f64,
}

#[derive(Deserialize)]
pub struct Asset {
    #[serde(rename = "_id")]
    pub id: String,
    pub url: String,
    pub width: f64,
    pub height: f64,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Picture {
    pub alt: String,
    pub crop: Crop,
    pub hotspot: Option<Hotspot>,
    pub asset: Option<Asset>,
}

#[derive(Deserialize)]
pub struct Translation {
    pub language: String,
    pub path: String,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Seo {
    pub meta_title: Option<String>,
    pub meta_description: Option<String>,
    pub no_index: bool,
    pub share_image: Option<Picture>,
}

// kit:blog
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Author {
    pub name: String,
    pub url: Option<String>,
}

/// The page that lists the articles.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Index {
    pub title: String,
    pub path: String,
}

// /kit:blog
#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Page {
    #[serde(rename = "_type")]
    pub kind: String,
    #[serde(rename = "_updatedAt")]
    pub updated_at: String,
    pub title: String,
    pub path: String,
    pub language: String,
    pub serve_markdown: Option<bool>,
    pub seo: Seo,
    pub translations: Vec<Translation>,
    pub sections: Vec<Value>,
    pub valid_from: Option<String>,
    pub body: Vec<Value>,
    pub text: Option<String>,
    // kit:blog
    pub excerpt: Option<String>,
    pub published_at: Option<String>,
    pub cover: Option<Picture>,
    pub author: Option<Author>,
    pub index: Option<Index>,
    pub articles: Vec<Value>,
    // /kit:blog
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Address {
    pub street: Option<String>,
    pub postal_code: Option<String>,
    pub city: Option<String>,
    pub country: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Site {
    pub name: String,
    pub meta_description: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub address: Address,
    pub profiles: Vec<String>,
    pub serve_llms: Option<bool>,
    pub llms: Option<String>,
    pub logo: Option<Picture>,
    pub share_image: Option<Picture>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct InventoryItem {
    #[serde(rename = "_type")]
    pub kind: String,
    #[serde(rename = "_updatedAt")]
    pub updated_at: String,
    pub title: String,
    pub path: String,
    pub language: String,
    pub published_at: String,
    pub no_index: bool,
    pub excerpt: String,
    pub description: Option<String>,
    pub translations: Vec<Translation>,
}

#[derive(Deserialize)]
pub struct Redirect {
    from: String,
    to: String,
    permanent: Option<bool>,
}

/// `decodeURI` of JavaScript: characters with a meaning in an address, such as %2F, stay as they are.
pub fn decode_uri(text: &str) -> Option<String> {
    let mut bytes = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let [first, tail @ ..] = rest {
        if *first != b'%' {
            bytes.push(*first);
            rest = tail;
            continue;
        }
        let code = tail.get(..2).filter(|code| code.iter().all(u8::is_ascii_hexdigit))?;
        let code = std::str::from_utf8(code).ok()?;
        let byte = u8::from_str_radix(code, 16).ok()?;
        if b";/?:@&=+$,#".contains(&byte) {
            bytes.extend_from_slice(&rest[..3]);
        } else {
            bytes.push(byte);
        }
        rest = &tail[2..];
    }
    String::from_utf8(bytes).ok()
}

pub fn clean_path(path: &str) -> String {
    // An address that is not valid stays as it is and finds no page.
    let decoded = decode_uri(path).unwrap_or_else(|| path.to_owned());
    let trimmed = decoded.trim_end_matches('/');
    if trimmed.is_empty() { "/".into() } else { trimmed.into() }
}

/// Where an old address leads. The Studio checks the form too, but a visitor must never be sent astray.
pub fn find_redirect(all: &[Redirect], path: &str) -> Option<(String, bool)> {
    let found = all.iter().find(|redirect| clean_path(&redirect.from) == path)?;
    let inside = found.to.starts_with('/') && !found.to.starts_with("//");
    if !inside && !found.to.starts_with("https://") {
        return None;
    }
    let to = decode_uri(&found.to).unwrap_or_else(|| found.to.clone());
    Some((encode_uri(&to), found.permanent != Some(false)))
}

async fn one<T: DeserializeOwned>(
    loader: &Loader,
    query: &str,
    params: Value,
    draft: bool,
) -> Result<Option<Content<T>>, LoadError> {
    let raw = loader.load(query, params, draft).await?;
    if raw.is_null() { Ok(None) } else { Ok(Some(Content::new(raw)?)) }
}

pub async fn get_page(
    loader: &Loader,
    config: &Config,
    path: &str,
    draft: bool,
) -> Result<Option<Content<Page>>, LoadError> {
    let params = json!({ "path": path, "language": config.language_of(path), "preview": draft });
    one(loader, &config.queries.page, params, draft).await
}

pub async fn get_site(
    loader: &Loader,
    config: &Config,
    language: &str,
    draft: bool,
) -> Result<Option<Content<Site>>, LoadError> {
    one(loader, &config.queries.site, json!({ "language": language }), draft).await
}

/// Every public page that search engines may list.
pub async fn get_inventory(loader: &Loader, config: &Config) -> Result<Vec<InventoryItem>, LoadError> {
    let languages: Vec<_> = config.public_languages().map(|language| &language.id).collect();
    let params = json!({ "languages": languages, "language": config.default_language });
    let raw = loader.load(&config.queries.inventory, params, false).await?;
    let mut items = Vec::<InventoryItem>::deserialize(&*raw)?;
    items.retain(|item| !item.no_index);
    Ok(items)
}

pub async fn get_redirect(loader: &Loader, config: &Config, path: &str) -> Result<Option<(String, bool)>, LoadError> {
    let raw = loader.load(&config.queries.redirects, json!({}), false).await?;
    Ok(find_redirect(&Vec::deserialize(&*raw)?, path))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_redirect_works_with_and_without_a_slash_at_the_end() {
        let all: Vec<Redirect> = serde_json::from_value(json!([
            { "from": "/blog/", "to": "/über", "permanent": true },
            { "from": "/away", "to": "//evil.example" },
            { "from": "/soon", "to": "https://example.com/a%20b", "permanent": false },
        ]))
        .unwrap();
        assert_eq!(find_redirect(&all, "/blog"), Some(("/%C3%BCber".into(), true)));
        assert_eq!(find_redirect(&all, "/away"), None);
        assert_eq!(find_redirect(&all, "/soon"), Some(("https://example.com/a%20b".into(), false)));
        assert_eq!(find_redirect(&all, "/nothing"), None);
    }

    #[test]
    fn an_address_is_decoded_like_in_a_browser() {
        assert_eq!(clean_path("/%C3%BCber-uns/"), "/über-uns");
        assert_eq!(clean_path("/a%2Fb"), "/a%2Fb");
        assert_eq!(clean_path("/"), "/");
        assert_eq!(decode_uri("/%E0%A4%A"), None);
        assert_eq!(decode_uri("/%ü"), None);
    }
}
