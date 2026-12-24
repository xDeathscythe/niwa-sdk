//! Clears the cache when Sanity says that something was published, changed or deleted.
use std::sync::Arc;

use axum::{
    Json,
    extract::State,
    http::{HeaderMap, HeaderName, StatusCode},
    response::{IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde_json::json;
use sha2::Sha256;

use super::{App, route::header};

/// The header is `t=TIME,v1=SIGNATURE`, and the signature covers `TIME.BODY`.
fn is_signed(secret: &str, signature: Option<&str>, body: &str) -> bool {
    let check = || {
        let (time, signature) = signature?.strip_prefix("t=")?.split_once(",v1=")?;
        let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).ok()?;
        mac.update(format!("{time}.{body}").as_bytes());
        mac.verify_slice(&BASE64_URL_SAFE_NO_PAD.decode(signature).ok()?).ok()
    };
    check().is_some()
}

/// The filter in scripts/setup.mjs leaves out drafts and messages from the contact form.
pub async fn revalidate(State(app): State<Arc<App>>, headers: HeaderMap, body: String) -> Response {
    let Some(secret) = &app.config.webhook_secret else {
        let error = json!({ "error": "SANITY_WEBHOOK_SECRET is missing" });
        return (StatusCode::SERVICE_UNAVAILABLE, Json(error)).into_response();
    };
    let signature = header(&headers, HeaderName::from_static("sanity-webhook-signature"));
    if !is_signed(secret, signature, &body) {
        return (StatusCode::UNAUTHORIZED, Json(json!({ "error": "Wrong signature" }))).into_response();
    }
    app.loader.clear_content().await;
    Json(json!({ "cleared": true })).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_webhook_refuses_a_message_without_a_signature() {
        // Made with encodeSignatureHeader("{}", 1700000000000, "secret") of @sanity/webhook.
        let good = "t=1700000000000,v1=g5khbRESh-O7KOJcD08x3_34McaMnuK5bC9nybgdNBs";
        assert!(is_signed("secret", Some(good), "{}"));
        assert!(!is_signed("secret", Some(good), "{ }"));
        assert!(!is_signed("other", Some(good), "{}"));
        assert!(!is_signed("secret", Some("t=1700000000000,v1="), "{}"));
        assert!(!is_signed("secret", None, "{}"));
    }
}
