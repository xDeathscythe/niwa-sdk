//! Files made from content: sitemap.xml, robots.txt, llms.txt, feed.xml and the Markdown pages.
use axum::{
    http::{HeaderName, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};

use super::{
    App,
    content::{InventoryItem, clean_path, get_inventory, get_page, get_site},
    load::LoadError,
    markdown::{one_line, page_markdown},
    seo::alternates,
};
// kit:blog
use super::i18n::moment;
// /kit:blog

fn xml(text: &str) -> String {
    // Control characters are not allowed in XML, escaped or not.
    let allowed: String = text.chars().filter(|c| !c.is_control() || "\t\n\r".contains(*c)).collect();
    super::rich_text::escape(&allowed)
}

// No shared cache may keep these files: the webhook could not clear it.
fn answer(body: String, kind: &'static str) -> Response {
    let headers = [(header::CONTENT_TYPE, kind), (header::CACHE_CONTROL, "public, max-age=0, must-revalidate")];
    (headers, body).into_response()
}

pub fn missing(text: &'static str) -> Response {
    (StatusCode::NOT_FOUND, [(header::CACHE_CONTROL, "no-store")], text).into_response()
}

pub async fn sitemap(app: &App) -> Result<Response, LoadError> {
    let config = &app.config;
    let row = |item: &InventoryItem| {
        let languages: String = alternates(config, &item.translations)
            .iter()
            .map(|other| {
                format!("<xhtml:link rel=\"alternate\" hreflang=\"{}\" href=\"{}\"/>", other.language, xml(&other.url))
            })
            .collect();
        format!(
            "<url><loc>{}</loc><lastmod>{}</lastmod>{languages}</url>",
            xml(&config.absolute(&item.path)),
            xml(&item.updated_at)
        )
    };
    let rows: Vec<_> = get_inventory(&app.loader, config).await?.iter().map(row).collect();
    let body = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:xhtml=\"http://www.w3.org/1999/xhtml\">\n{}\n</urlset>\n",
        rows.join("\n")
    );
    Ok(answer(body, "application/xml; charset=utf-8"))
}

pub fn robots(app: &App) -> Response {
    let rules = if app.config.indexable() { "Allow: /\nDisallow: /api/\nDisallow: /studio" } else { "Disallow: /" };
    let body = format!("User-agent: *\n{rules}\n\nSitemap: {}/sitemap.xml\n", app.config.origin);
    answer(body, "text/plain; charset=utf-8")
}

/// The list of pages for AI agents, in the language of the address: /llms.txt and /it/llms.txt.
pub async fn llms(app: &App, language: &str) -> Result<Response, LoadError> {
    let config = &app.config;
    let site = get_site(&app.loader, config, language, false).await?;
    let Some(site) = site.filter(|site| site.serve_llms != Some(false)) else {
        return Ok(missing("Not found"));
    };
    let kind = "text/plain; charset=utf-8";
    if let Some(text) = &site.llms {
        return Ok(answer(text.replace("{origin}", &config.origin), kind));
    }
    let row = |item: &InventoryItem| {
        let about = item.description.as_ref().map(|text| format!(": {}", one_line(text)));
        format!("- [{}]({}){}", item.title, config.absolute(&item.path), about.unwrap_or_default())
    };
    let mut parts = vec![
        format!("# {}", site.name),
        format!("> {}", site.meta_description),
        "Add .md to the address of a page, or ask for text/markdown, to read it as Markdown.".into(),
    ];
    let mut group = |title: &str, rows: Vec<String>| {
        if !rows.is_empty() {
            parts.extend([format!("## {title}"), rows.join("\n")]);
        }
    };
    let mut pages = get_inventory(&app.loader, config).await?;
    pages.retain(|item| item.language == language);
    let (articles, pages): (Vec<_>, Vec<_>) = pages.iter().partition(|item| item.kind == "article");
    group("Pages", pages.into_iter().map(row).collect());
    group("Articles", articles.into_iter().map(row).collect());
    let others = config.public_languages().filter(|other| other.id != language).map(|other| {
        let home = config.home_path(&other.id);
        format!("- [{}]({}{}/llms.txt)", other.title, config.origin, home.trim_end_matches('/'))
    });
    group("Other languages", others.collect());
    Ok(answer(parts.join("\n\n") + "\n", kind))
}

// kit:blog
pub async fn feed(app: &App, language: &str) -> Result<Response, LoadError> {
    let config = &app.config;
    let site = get_site(&app.loader, config, language, false).await?;
    let (name, about) = site.map_or_else(Default::default, |site| (xml(&site.name), xml(&site.meta_description)));
    let mut articles = get_inventory(&app.loader, config).await?;
    articles.retain(|item| item.kind == "article" && item.language == language);
    articles.sort_by(|a, b| b.published_at.cmp(&a.published_at));
    let items: String = articles
        .iter()
        .take(50)
        .map(|item| {
            let address = xml(&config.absolute(&item.path));
            let date = moment(&item.published_at).map(|time| time.strftime("%a, %d %b %Y %H:%M:%S GMT").to_string());
            format!(
                "<item><title>{}</title><link>{address}</link><guid>{address}</guid><pubDate>{}</pubDate><description>{}</description></item>",
                xml(&item.title),
                date.unwrap_or_default(),
                xml(&item.excerpt)
            )
        })
        .collect();
    let body = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\"><channel><title>{name}</title><link>{}</link><description>{about}</description><language>{language}</language>{items}</channel></rss>\n",
        xml(&config.absolute(&config.home_path(language)))
    );
    Ok(answer(body, "application/rss+xml; charset=utf-8"))
}

// /kit:blog
/// One page as Markdown, for /about.md and for requests that accept text/markdown.
pub async fn markdown(app: &App, address: &str) -> Result<Response, LoadError> {
    let config = &app.config;
    let path = clean_path(address);
    let language = config.language_of(&path);
    let (page, site) =
        tokio::try_join!(get_page(&app.loader, config, &path, false), get_site(&app.loader, config, language, false))?;
    let (Some(page), Some(site)) = (page, site) else { return Ok(missing("Not found")) };
    if page.serve_markdown == Some(false) {
        return Ok(missing("This page has no Markdown version"));
    }
    let mut response = answer(page_markdown(config, &page, &site), "text/markdown; charset=utf-8");
    // The HTML page is the one to show in search results.
    let link = format!("<{}>; rel=\"canonical\"", config.absolute(&page.path));
    let more: [(HeaderName, &str); 3] =
        [(header::VARY, "Accept"), (header::LINK, &link), (header::CONTENT_LANGUAGE, &page.language)];
    for (name, value) in more {
        if let Ok(value) = HeaderValue::from_str(value) {
            response.headers_mut().insert(name, value);
        }
    }
    Ok(response)
}
