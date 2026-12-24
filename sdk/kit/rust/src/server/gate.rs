//! The password for the whole site, and the headers of every answer.
use std::sync::Arc;

use axum::{
    extract::{Request, State},
    http::{HeaderValue, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use super::{App, route::header as value_of};

/// With SITE_PASSWORD="user:password" the whole site asks for it.
fn allowed(expected: Option<&str>, path: &str, authorization: Option<&str>) -> bool {
    let Some(expected) = expected else { return true };
    // Sanity signs this request itself.
    if path == "/api/revalidate" {
        return true;
    }
    let given = authorization
        .and_then(|value| value.split_once(' '))
        .filter(|(scheme, _)| scheme.eq_ignore_ascii_case("basic"))
        .and_then(|(_, value)| BASE64_STANDARD.decode(value).ok())
        .unwrap_or_default();
    Sha256::digest(given).ct_eq(&Sha256::digest(expected)).into()
}

pub async fn guard(State(app): State<Arc<App>>, request: Request, next: Next) -> Response {
    let authorization = value_of(request.headers(), header::AUTHORIZATION);
    let mut response = if allowed(app.config.password.as_deref(), request.uri().path(), authorization) {
        next.run(request).await
    } else {
        let headers = [
            (header::WWW_AUTHENTICATE, "Basic realm=\"Preview\", charset=\"UTF-8\""),
            (header::CACHE_CONTROL, "no-store"),
        ];
        (StatusCode::UNAUTHORIZED, headers, "Password required").into_response()
    };
    // The Studio shows the site in a frame on the same origin.
    for (name, value) in [
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "strict-origin-when-cross-origin"),
        ("x-frame-options", "SAMEORIGIN"),
        ("permissions-policy", "camera=(), geolocation=()"),
    ] {
        response.headers_mut().insert(name, HeaderValue::from_static(value));
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_password_is_asked_everywhere_except_on_the_signed_webhook() {
        assert!(allowed(None, "/", None));
        let password = Some("client:p:ä");
        let basic = |text: &str| format!("Basic {}", BASE64_STANDARD.encode(text));
        assert!(allowed(password, "/", Some(&basic("client:p:ä"))));
        assert!(!allowed(password, "/", None));
        assert!(!allowed(password, "/", Some(&basic("client:"))));
        assert!(allowed(password, "/api/revalidate", None));
    }
}
