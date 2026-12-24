//! Shows drafts to an editor who comes from the Studio.
use std::{collections::HashMap, sync::Arc};

use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde_json::json;
use sha2::Sha256;
use url::Url;

use super::{App, config::Config, load::LoadError, route::header as value_of};

const COOKIE: &str = "site-preview";

/// Nobody can make this value without the read token. A new token ends every preview.
fn proof(token: &str) -> Option<Hmac<Sha256>> {
    let mut mac = Hmac::<Sha256>::new_from_slice(token.as_bytes()).ok()?;
    mac.update(b"preview");
    Some(mac)
}

pub fn is_preview(config: &Config, headers: &HeaderMap) -> bool {
    let cookies = value_of(headers, header::COOKIE).unwrap_or_default();
    let given = cookies.split(';').find_map(|cookie| cookie.trim().strip_prefix(COOKIE)?.strip_prefix('='));
    let given = given.and_then(|value| BASE64_URL_SAFE_NO_PAD.decode(value).ok());
    let expected = config.read_token.as_deref().and_then(proof);
    given.zip(expected).is_some_and(|(given, mac)| mac.verify_slice(&given).is_ok())
}

fn cookie(config: &Config, value: &str) -> String {
    // The Studio can be on another domain, and it shows the site in a frame.
    let site = if config.origin.starts_with("https:") { "Secure; SameSite=None; Partitioned" } else { "SameSite=Lax" };
    let end = if value.is_empty() { "; Max-Age=0" } else { "" };
    format!("{COOKIE}={value}; Path=/; HttpOnly; {site}{end}")
}

/// The same check as `@sanity/preview-url-secret`: a secret that Sanity made for one signed-in editor
/// in the last hour, or the one of a shared preview.
async fn is_valid(app: &App, secret: &str) -> Result<bool, LoadError> {
    let query = r#"count(*[_type == "sanity.previewUrlSecret" && secret == $secret && dateTime(_updatedAt) > dateTime(now()) - 3600]
        + *[_id == "sanity-preview-url-secret.share-access" && _type == "sanity.previewUrlShareAccess" && secret == $secret]) > 0"#;
    let answer = app.loader.ask("2025-02-19", "raw", query, &json!({ "secret": secret })).await?;
    Ok(answer == true)
}

/// The Studio opens this.
pub async fn enable(State(app): State<Arc<App>>, Query(query): Query<HashMap<String, String>>) -> Response {
    let Some(mac) = app.config.read_token.as_deref().and_then(proof) else {
        return (StatusCode::SERVICE_UNAVAILABLE, "SANITY_READ_TOKEN is missing").into_response();
    };
    let value = |name: &str| query.get(name).map(String::as_str).unwrap_or_default();
    let secret = value("sanity-preview-secret");
    match is_valid(&app, secret).await {
        Ok(true) if !secret.trim().is_empty() => {}
        Ok(_) => return (StatusCode::UNAUTHORIZED, "Wrong secret").into_response(),
        Err(error) => {
            eprintln!("Preview: {error}");
            return (StatusCode::SERVICE_UNAVAILABLE, "Sanity does not answer").into_response();
        }
    }
    // Only the path is used, so the address cannot lead to another site.
    let page = Url::parse("http://localhost").and_then(|base| base.join(value("sanity-preview-pathname")));
    let to = page.map_or_else(|_| "/".into(), |page| format!("/{}", page.path().trim_start_matches('/')));
    let proof = BASE64_URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());
    let headers = [(header::SET_COOKIE, cookie(&app.config, &proof)), (header::LOCATION, to)];
    (StatusCode::TEMPORARY_REDIRECT, headers).into_response()
}

/// The Studio opens the address, the bar on the page sends a form.
pub async fn disable(State(app): State<Arc<App>>) -> Response {
    let headers = [(header::SET_COOKIE, cookie(&app.config, "")), (header::LOCATION, "/".into())];
    (StatusCode::SEE_OTHER, headers).into_response()
}

#[cfg(test)]
mod tests {
    use super::{super::config::test_config, *};

    #[test]
    fn a_cookie_needs_the_read_token() {
        let config = test_config(&[("SANITY_READ_TOKEN", "token")]);
        let with = |cookie: &str| HeaderMap::from_iter([(header::COOKIE, cookie.parse().unwrap())]);
        let value = |token: &str| BASE64_URL_SAFE_NO_PAD.encode(proof(token).unwrap().finalize().into_bytes());
        assert!(is_preview(&config, &with(&format!("a=b; {COOKIE}={}", value("token")))));
        assert!(!is_preview(&config, &with(&format!("{COOKIE}={}", value("other")))));
        assert!(!is_preview(&config, &with(&format!("{COOKIE}=1"))));
        assert!(!is_preview(&test_config(&[]), &with(&format!("{COOKIE}={}", value("")))));
    }
}
