//! Answers every address that is not an API: pages, files made from content, files on disk and the Studio.
use std::{convert::Infallible, sync::Arc};

use axum::{
    extract::{Request, State},
    http::{HeaderValue, StatusCode, header},
    response::{Html, IntoResponse, Response},
};
use minijinja::value::Serde;
use serde_json::{Value, json};
use tower::ServiceExt;
use tower_http::services::{ServeDir, ServeFile};

use super::{
    App,
    content::{Content, Page, Site, clean_path, get_page, get_redirect, get_site},
    files,
    load::LoadError,
    preview::is_preview,
    route::{Route, route},
    seo::{json_for_script, page_seo, structured_data},
};
// kit:niwa
use super::niwa::get_offers;
// /kit:niwa

#[derive(Debug, thiserror::Error)]
enum PageError {
    #[error("Sanity: {0}")]
    Load(#[from] LoadError),
    // The alternate form names the template and the line.
    #[error("{0:#}")]
    Template(#[from] minijinja::Error),
    #[error(transparent)]
    Never(#[from] Infallible),
}

pub async fn answer(State(app): State<Arc<App>>, request: Request) -> Response {
    let path = request.uri().path().to_owned();
    respond(&app, request).await.unwrap_or_else(|error| {
        eprintln!("{path}: {error}");
        let language = app.config.language_of(&path);
        let context = json!({ "language": language, "t": app.config.words(language) });
        let body = render(&app, "error.html", context).unwrap_or_else(|_| "Something went wrong".to_owned());
        (StatusCode::SERVICE_UNAVAILABLE, [(header::CACHE_CONTROL, "no-store")], Html(body)).into_response()
    })
}

async fn respond(app: &App, request: Request) -> Result<Response, PageError> {
    let path = request.uri().path();
    match route(&app.config, request.uri(), request.headers()) {
        Route::Invalid => Ok((StatusCode::BAD_REQUEST, "Bad request").into_response()),
        // The redirect of the homepage depends on the visitor.
        Route::Redirect { to, status } => {
            let headers = [(header::LOCATION, to), (header::CACHE_CONTROL, "no-store".into())];
            Ok((status, headers).into_response())
        }
        Route::Markdown(path) => Ok(files::markdown(app, &path).await?),
        Route::File { name: "llms.txt", language } => Ok(files::llms(app, &language).await?),
        // kit:blog
        Route::File { name: "feed.xml", language } => Ok(files::feed(app, &language).await?),
        // /kit:blog
        Route::Pass if path == "/sitemap.xml" => Ok(files::sitemap(app).await?),
        Route::Pass if path == "/robots.txt" => Ok(files::robots(app)),
        Route::Pass if path.starts_with("/api/") => Ok(files::missing("Not found")),
        Route::Pass if path == "/studio" || path.starts_with("/studio/") => studio(request).await,
        Route::Pass => {
            let (path, draft) = (clean_path(path), is_preview(&app.config, request.headers()));
            match public_file(request).await? {
                Some(file) => Ok(file),
                // An old address such as /about.html can have a redirect.
                None => page(app, &path, draft).await,
            }
        }
        Route::File { .. } | Route::Page => {
            page(app, &clean_path(path), is_preview(&app.config, request.headers())).await
        }
    }
}

/// A file in public/, or None. The names stay the same after a deploy, so the browser asks each time.
async fn public_file(request: Request) -> Result<Option<Response>, Infallible> {
    let folder = ServeDir::new("public").append_index_html_on_directories(false);
    let mut file = folder.oneshot(request).await?.into_response();
    file.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    Ok((file.status() != StatusCode::NOT_FOUND).then_some(file))
}

/// The Studio is one page that reads the rest of the address itself.
async fn studio(request: Request) -> Result<Response, PageError> {
    let (parts, _) = request.into_parts();
    let again = Request::from_parts(parts.clone(), axum::body::Body::empty());
    if let Some(file) = public_file(Request::from_parts(parts, axum::body::Body::empty())).await? {
        return Ok(file);
    }
    let index = ServeFile::new("public/studio/index.html").oneshot(again).await?.into_response();
    if index.status() == StatusCode::NOT_FOUND {
        return Ok("Run \"npm run setup\" to connect a Sanity project, then \"npm run studio\".".into_response());
    }
    Ok(index)
}

async fn page(app: &App, path: &str, draft: bool) -> Result<Response, PageError> {
    let App { config, loader, .. } = app;
    let language = config.language_of(path);
    let (page, site) =
        tokio::try_join!(get_page(loader, config, path, draft), get_site(loader, config, language, draft))?;
    let site = match site {
        Some(site) => site,
        // The site document is not published yet.
        None => Content::new(Arc::new(json!({ "name": "Website" }))).map_err(LoadError::from)?,
    };
    if page.is_none()
        && let Some((to, permanent)) = get_redirect(loader, config, path).await?
    {
        let status = if permanent { StatusCode::PERMANENT_REDIRECT } else { StatusCode::TEMPORARY_REDIRECT };
        return Ok((status, [(header::LOCATION, to)]).into_response());
    }
    let mut context = shared(app, &site, page.as_ref(), language, draft);
    let (status, template) = match &page {
        None => (StatusCode::NOT_FOUND, "not-found.html"),
        Some(page) => {
            context["page"] = Value::clone(&page.raw);
            context["seo"] = json!(page_seo(config, page, &site));
            context["structured"] = json!(json_for_script(&structured_data(config, page, &site)));
            // kit:niwa
            if page.sections.iter().any(|section| section["_type"] == "offers") {
                context["offers"] = json!(get_offers(app, language).await);
            }
            // /kit:niwa
            (StatusCode::OK, "page.html")
        }
    };
    let headers = [
        (header::CACHE_CONTROL, if draft { "private, no-store" } else { "public, max-age=0, must-revalidate" }),
        // The same address answers with Markdown.
        (header::VARY, "Accept"),
    ];
    Ok((status, headers, Html(render(app, template, context)?)).into_response())
}

/// What templates/shell.html needs around every page.
fn shared(app: &App, site: &Content<Site>, page: Option<&Content<Page>>, language: &str, draft: bool) -> Value {
    let config = &app.config;
    let translated = |id: &str| page?.translations.iter().find(|item| item.language == id);
    let languages: Vec<_> = config
        .public_languages()
        .map(|item| {
            let path = translated(&item.id).map_or_else(|| config.home_path(&item.id), |found| found.path.clone());
            json!({ "id": item.id, "title": item.title, "path": path })
        })
        .collect();
    let context = json!({
        "language": language,
        "t": config.words(language),
        "home": config.home_path(language),
        "site": Value::clone(&site.raw),
        "languages": languages,
        "preview": draft,
        "turnstile_key": config.turnstile_key,
    });
    // kit:niwa
    let mut context = context;
    if let Some(niwa) = &config.niwa {
        context["niwa"] = json!({ "src": format!("{}/embed.js", niwa.base), "store": niwa.store });
    }
    // /kit:niwa
    context
}

fn render(app: &App, template: &str, context: Value) -> Result<String, minijinja::Error> {
    app.templates.get_template(template)?.render(minijinja::Value::from(Serde(context)))
}
