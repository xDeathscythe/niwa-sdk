//! The contact form: checks, then saves the message in Sanity and sends an email.
use std::{
    collections::HashMap,
    net::SocketAddr,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{
    Form, Json,
    extract::{ConnectInfo, FromRequest, Multipart, Request, State},
    http::{HeaderMap, HeaderName, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde_json::{Value, json};
use tokio::sync::Mutex;
use url::Url;
use uuid::Uuid;

use super::{
    App,
    config::{Config, encode_uri},
    load::{LoadError, Loader, checked},
    markdown::one_line,
    route::header as value_of,
};

// Without JavaScript a browser sends up to nine bytes for one letter, and a message has 5,000.
pub const MAX_BYTES: usize = 60_000;

type Fields = HashMap<String, String>;

#[derive(Clone, Copy, PartialEq)]
enum Outcome {
    Sent,
    Invalid,
    TooMany,
    Failed,
}

impl Outcome {
    /// The key in src/i18n and the ID on the page.
    fn key(self) -> &'static str {
        match self {
            Self::Sent => "formSent",
            Self::Invalid => "formInvalid",
            Self::TooMany => "formTooMany",
            Self::Failed => "formFailed",
        }
    }

    fn status(self) -> StatusCode {
        match self {
            Self::Sent => StatusCode::OK,
            Self::Invalid => StatusCode::BAD_REQUEST,
            Self::TooMany => StatusCode::TOO_MANY_REQUESTS,
            Self::Failed => StatusCode::BAD_GATEWAY,
        }
    }
}

const WINDOW: Duration = Duration::from_secs(10 * 60);
const PER_WINDOW: usize = 5;

/// ponytail: counts inside one server process. With many instances add a rule in the firewall of the host.
#[derive(Default)]
pub struct Visitors(Mutex<HashMap<String, Vec<Instant>>>);

impl Visitors {
    async fn too_many(&self, address: &str, now: Instant) -> bool {
        let mut seen = self.0.lock().await;
        if seen.len() > 5000 {
            seen.clear();
        }
        let times = seen.entry(address.to_owned()).or_default();
        times.retain(|time| now.duration_since(*time) < WINDOW);
        times.push(now);
        times.len() > PER_WINDOW
    }
}

#[derive(Debug, PartialEq)]
struct Message {
    name: String,
    email: String,
    message: String,
}

fn is_email(text: &str) -> bool {
    let allowed = |part: &str| !part.is_empty() && !part.contains(|c: char| c.is_whitespace() || "@<>\"".contains(c));
    text.split_once('@').is_some_and(|(name, host)| {
        let dot_inside = host.match_indices('.').any(|(at, _)| at > 0 && at + 1 < host.len());
        allowed(name) && allowed(host) && dot_inside
    })
}

fn read_message(form: &Fields) -> Option<Message> {
    let field = |name: &str, max: usize| {
        let value = form.get(name).filter(|value| value.chars().count() <= max);
        value.map(|value| value.trim()).unwrap_or_default()
    };
    let (name, email, message) = (one_line(field("name", 120)), field("email", 254), field("message", 5000));
    let complete = !name.is_empty() && message.chars().count() >= 5 && is_email(email);
    complete.then(|| Message { name, email: email.into(), message: message.into() })
}

/// People leave the hidden field empty and need longer than two seconds.
fn looks_automatic(form: &Fields) -> bool {
    let quick = |took: &String| took.trim().is_empty() || took.parse::<f64>().is_ok_and(|took| took < 2000.0);
    form.get("website").is_some_and(|value| !value.is_empty()) || form.get("took").is_some_and(quick)
}

async fn turnstile(app: &App, form: &Fields, address: &str) -> Result<bool, LoadError> {
    let Some(secret) = &app.config.turnstile_secret else { return Ok(true) };
    let response = form.get("cf-turnstile-response").map(String::as_str).unwrap_or_default();
    let body = [("secret", secret.as_str()), ("response", response), ("remoteip", address)];
    let url = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    let answer: Value = app.loader.http.post(url).form(&body).send().await?.json().await?;
    Ok(answer["success"] == true)
}

/// False when the site has no key for it.
async fn save(
    loader: &Loader,
    config: &Config,
    message: &Message,
    page: &str,
    language: &str,
) -> Result<bool, LoadError> {
    let (Some(token), Some(_)) = (&config.write_token, &config.project_id) else { return Ok(false) };
    let Config { api_host, api_version, dataset, .. } = config;
    // The dot in the ID keeps the message private, also in a public dataset.
    let document = json!({
        "_id": format!("submission.{}", Uuid::new_v4()), "_type": "submission", "name": message.name,
        "email": message.email, "message": message.message, "page": page, "language": language,
    });
    let request = loader
        .http
        .post(format!("{api_host}/v{api_version}/data/mutate/{dataset}"))
        .bearer_auth(token)
        .json(&json!({ "mutations": [{ "create": document }] }));
    checked(request.send().await?).await?;
    Ok(true)
}

/// False when the site has no key for it.
async fn send(loader: &Loader, config: &Config, message: &Message, page: &str) -> Result<bool, LoadError> {
    let Some(mail) = &config.mail else { return Ok(false) };
    let Message { name, email, message } = message;
    let request = loader.http.post("https://api.resend.com/emails").bearer_auth(&mail.key).json(&json!({
        "from": mail.from, "to": [mail.to], "reply_to": email,
        "subject": format!("{name} ({page})"), "text": format!("{message}\n\n{name}\n{email}"),
    }));
    checked(request.send().await?).await?;
    Ok(true)
}

async fn deliver(app: &App, message: &Message, page: &str, language: &str) -> Outcome {
    let App { config, loader, .. } = app;
    let (saved, sent) =
        tokio::join!(save(loader, config, message, page, language), send(loader, config, message, page));
    let results = [saved, sent];
    for error in results.iter().filter_map(|result| result.as_ref().err()) {
        eprintln!("Contact form: {error}");
    }
    if results.iter().any(|result| matches!(result, Ok(true))) {
        return Outcome::Sent;
    }
    if config.dev && results.iter().all(Result::is_ok) {
        println!("Contact form works. Connect Sanity or Resend to receive messages (see .env.example).");
        return Outcome::Sent;
    }
    // A message nobody receives must not look sent.
    eprintln!("Contact form: set SANITY_WRITE_TOKEN, or RESEND_API_KEY with CONTACT_FROM and CONTACT_TO.");
    Outcome::Failed
}

fn same_site(headers: &HeaderMap) -> bool {
    let from = value_of(headers, header::ORIGIN).and_then(|origin| Url::parse(origin).ok());
    let host = value_of(headers, HeaderName::from_static("x-forwarded-host")).or(value_of(headers, header::HOST));
    from.zip(host).is_some_and(|(from, host)| {
        let name = from.host_str().unwrap_or_default();
        host == from.port().map_or_else(|| name.to_owned(), |port| format!("{name}:{port}"))
    })
}

/// The browser sends one of these forms with JavaScript and the other without.
async fn read_form(request: Request) -> Option<Fields> {
    let kind = value_of(request.headers(), header::CONTENT_TYPE)?;
    if !kind.starts_with("multipart/form-data") {
        return Form::<Fields>::from_request(request, &()).await.ok().map(|Form(fields)| fields);
    }
    let mut form = Multipart::from_request(request, &()).await.ok()?;
    let mut fields = Fields::new();
    while let Some(field) = form.next_field().await.ok()? {
        let name = field.name().unwrap_or_default().to_owned();
        fields.insert(name, field.text().await.ok()?);
    }
    Some(fields)
}

fn is_page(path: &str) -> bool {
    path.starts_with('/')
        && !path.starts_with("//")
        && path.chars().count() <= 301
        && !path.contains(|c: char| c.is_whitespace() || "?#\\".contains(c))
}

pub async fn contact(
    State(app): State<Arc<App>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    request: Request,
) -> Response {
    // Read before any refusal: a connection with an unread body breaks, and the browser never sees the answer.
    let form = read_form(request).await;
    if !same_site(&headers) {
        return (StatusCode::FORBIDDEN, "Not allowed").into_response();
    }
    let Some(form) = form else {
        return (StatusCode::BAD_REQUEST, "Not allowed").into_response();
    };
    let value = |name: &str| form.get(name).map(String::as_str).unwrap_or_default();
    let language = Some(value("language")).filter(|id| app.config.has_language(id));
    let language = language.unwrap_or(&app.config.default_language);
    let page = Some(value("page")).filter(|page| is_page(page)).unwrap_or("/");
    // Behind a proxy the first address is the visitor.
    let forwarded = value_of(&headers, HeaderName::from_static("x-forwarded-for")).unwrap_or_default();
    let forwarded = forwarded.split(',').next().unwrap_or_default().trim();
    let address = if forwarded.is_empty() { peer.ip().to_string() } else { forwarded.to_owned() };

    let outcome = match read_message(&form) {
        None => Outcome::Invalid,
        // A bot learns nothing from the answer.
        Some(_) if looks_automatic(&form) => Outcome::Sent,
        Some(_) if app.visitors.too_many(&address, Instant::now()).await => Outcome::TooMany,
        Some(message) => match turnstile(&app, &form, &address).await {
            Ok(true) => deliver(&app, &message, page, language).await,
            _ => Outcome::Failed,
        },
    };
    let fresh = (header::CACHE_CONTROL, "no-store".to_owned());
    if value_of(&headers, header::ACCEPT).is_some_and(|accept| accept.contains("application/json")) {
        let message = app.config.word(language, outcome.key());
        let answer = json!({ "sent": outcome == Outcome::Sent, "message": message });
        return (outcome.status(), [fresh], Json(answer)).into_response();
    }
    // Without JavaScript the browser goes back to the page, which shows the matching sentence.
    let to = (header::LOCATION, format!("{}#{}", encode_uri(page), outcome.key()));
    (StatusCode::SEE_OTHER, [fresh, to]).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(changes: &[(&str, &str)]) -> Fields {
        let person = [("name", "Ana"), ("email", "ana@example.com"), ("message", "Hello there")];
        let all = person.iter().chain(changes);
        all.map(|(name, value)| ((*name).to_owned(), (*value).to_owned())).collect()
    }

    #[test]
    fn the_form_accepts_people() {
        let message = read_message(&form(&[("name", " Ana\nBell ")])).unwrap();
        assert_eq!((message.name.as_str(), message.email.as_str()), ("Ana Bell", "ana@example.com"));
        let long = "x".repeat(5001);
        for wrong in [
            ("email", "ana"),
            ("email", "ana@example."),
            ("email", "a@b.co\nBcc: c@d.co"),
            ("message", "Hi"),
            ("name", ""),
            ("message", &long),
        ] {
            assert_eq!(read_message(&form(&[wrong])), None, "{wrong:?}");
        }
        assert!(!looks_automatic(&form(&[])));
        assert!(looks_automatic(&form(&[("website", "x")])));
        assert!(looks_automatic(&form(&[("took", "900")])));
    }

    #[tokio::test]
    async fn the_form_slows_down_everybody_else() {
        let visitors = Visitors::default();
        let now = Instant::now();
        let mut results = Vec::new();
        for _ in 0..7 {
            results.push(visitors.too_many("192.0.2.1", now).await);
        }
        assert_eq!(results, [false, false, false, false, false, true, true]);
        assert!(!visitors.too_many("192.0.2.1", now + Duration::from_secs(11 * 60)).await);
    }

    #[test]
    fn a_form_comes_from_this_site_and_goes_back_to_it() {
        let from = |origin: &str| {
            let headers = [(header::ORIGIN, origin), (header::HOST, "example.com:3000")];
            same_site(&headers.into_iter().map(|(name, value)| (name, value.parse().unwrap())).collect())
        };
        assert!(from("http://example.com:3000"));
        assert!(!from("https://evil.example"));
        assert!(!from("null"));
        assert!(is_page("/it/über"));
        for path in ["//evil.example", "https://evil.example", "/a b", "/\\evil.example"] {
            assert!(!is_page(path), "{path}");
        }
    }
}
