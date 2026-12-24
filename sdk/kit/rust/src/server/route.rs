//! Decides what happens to an address before a page is made.
use axum::http::{HeaderMap, HeaderName, StatusCode, Uri, header};

use super::{config::Config, content::decode_uri};

#[derive(Debug, PartialEq)]
pub enum Route {
    Redirect {
        to: String,
        status: StatusCode,
    },
    Markdown(String),
    /// A file, the Studio or an API.
    Pass,
    /// An address that cannot be read. Answer 400.
    Invalid,
    /// llms.txt or feed.xml of one language.
    File {
        name: &'static str,
        language: String,
    },
    Page,
}

pub fn header(headers: &HeaderMap, name: HeaderName) -> Option<&str> {
    headers.get(name)?.to_str().ok()
}

/// Agents ask for text/markdown. Browsers never do.
pub fn wants_markdown(accept: Option<&str>) -> bool {
    let quality = |wanted: &str| {
        let mut entries = accept.unwrap_or_default().split(',').map(|entry| entry.split(';').map(str::trim));
        let options = entries.find_map(|mut entry| (entry.next() == Some(wanted)).then_some(entry));
        options.map_or(0.0, |mut options| {
            options.find_map(|option| option.strip_prefix("q=")).map_or(1.0, |q| q.parse().unwrap_or(0.0))
        })
    };
    let markdown: f32 = quality("text/markdown");
    markdown > 0.0 && markdown >= quality("text/html")
}

/// The best language of the site for a visitor, or None when none matches.
pub fn preferred_language<'a>(header: Option<&str>, available: &[&'a str]) -> Option<&'a str> {
    let mut wanted: Vec<(String, f32)> = header
        .unwrap_or_default()
        .split(',')
        .map(|part| {
            let mut options = part.split(';').map(str::trim);
            let tag = options.next().unwrap_or_default().to_lowercase();
            let q = options.find_map(|option| option.strip_prefix("q="));
            (tag, q.map_or(1.0, |q| q.parse().unwrap_or(0.0)))
        })
        .filter(|(tag, q)| !tag.is_empty() && *q > 0.0)
        .collect();
    wanted.sort_by(|a, b| b.1.total_cmp(&a.1));
    let base = |tag: &str| tag.split('-').next().unwrap_or_default().to_lowercase();
    wanted.iter().find_map(|(tag, _)| {
        // sr-Latn-RS finds sr-Latn first. A reader of sr-RS still gets it rather than another language.
        available
            .iter()
            .filter(|id| format!("{tag}-").starts_with(&format!("{}-", id.to_lowercase())))
            .max_by_key(|id| id.len())
            .or_else(|| available.iter().find(|id| base(id) == base(tag)))
            .copied()
    })
}

const CONTENT_FILES: [&str; 2] = ["llms.txt", "feed.xml"];

fn is_file(path: &str) -> bool {
    let last = path.rsplit('/').next().unwrap_or_default();
    let ending = last.rsplit_once('.').map_or("", |(_, ending)| ending);
    !ending.is_empty()
        && ending != "md"
        && ending.chars().all(|c| c.is_ascii_alphanumeric())
        && !CONTENT_FILES.contains(&last)
}

pub fn route(config: &Config, uri: &Uri, headers: &HeaderMap) -> Route {
    let path = uri.path();
    // Browsers read "//example.com" and "/\\example.com" as the address of another site.
    if decode_uri(path).is_none() || path.starts_with("//") || path.contains('\\') {
        return Route::Invalid;
    }
    let search = uri.query().map(|query| format!("?{query}")).unwrap_or_default();
    let redirect =
        |path: &str, status| Route::Redirect { to: format!("/{}{search}", path.trim_start_matches('/')), status };
    let inside = path.strip_prefix('/').unwrap_or(path);
    let (first, rest) = inside.split_once('/').unwrap_or((inside, ""));
    if ["api", "studio"].contains(&first) || is_file(path) {
        return Route::Pass;
    }
    let several = config.languages.len() > 1;
    // The default language has no prefix, so the prefixed address would be a second copy.
    if several && first == config.default_language {
        return redirect(rest, StatusCode::PERMANENT_REDIRECT);
    }
    if path != "/" && path.ends_with('/') {
        return redirect(path.trim_end_matches('/'), StatusCode::PERMANENT_REDIRECT);
    }
    if let Some(page) = path.strip_suffix(".md") {
        return Route::Markdown(if page == "/index" { "/".into() } else { page.into() });
    }
    let language = if several && config.has_language(first) { first } else { &config.default_language };
    let file = if language == config.default_language { inside } else { rest };
    if let Some(name) = CONTENT_FILES.into_iter().find(|name| *name == file) {
        return Route::File { name, language: language.into() };
    }
    if wants_markdown(header(headers, header::ACCEPT)) {
        return Route::Markdown(path.into());
    }
    // Only the homepage follows the browser language, and only for someone who arrives from outside.
    // Inside the site the visitor has already chosen, so no cookie is needed to remember it.
    let arrives = header(headers, HeaderName::from_static("sec-fetch-site")) != Some("same-origin");
    if path == "/" && several && arrives {
        let available: Vec<&str> = config.public_languages().map(|language| language.id.as_str()).collect();
        let language = preferred_language(header(headers, header::ACCEPT_LANGUAGE), &available);
        if let Some(language) = language.filter(|language| *language != config.default_language) {
            return redirect(&config.home_path(language), StatusCode::TEMPORARY_REDIRECT);
        }
    }
    Route::Page
}

#[cfg(test)]
mod tests {
    use super::{super::config::test_config, *};

    fn ask(path: &str, headers: &[(&'static str, &str)]) -> Route {
        let headers =
            headers.iter().map(|(name, value)| (HeaderName::from_static(name), value.parse().unwrap())).collect();
        route(&test_config(&[]), &path.parse().unwrap(), &headers)
    }

    #[test]
    fn only_a_client_that_prefers_markdown_gets_it() {
        for accept in ["text/markdown", "text/markdown, text/html;q=0.9"] {
            assert!(wants_markdown(Some(accept)), "{accept}");
        }
        for accept in
            ["text/html, text/markdown;q=0.5", "text/markdown;q=0", "text/html,application/xhtml+xml,*/*;q=0.8"]
        {
            assert!(!wants_markdown(Some(accept)), "{accept}");
        }
        assert!(!wants_markdown(None));
    }

    #[test]
    fn addresses_go_to_the_right_place() {
        let config = test_config(&[]);
        assert_eq!(ask("/about.md", &[]), Route::Markdown("/about".into()));
        assert_eq!(ask("/index.md", &[]), Route::Markdown("/".into()));
        for path in ["/api/contact", "/studio/structure", "/logo.svg"] {
            assert_eq!(ask(path, &[]), Route::Pass, "{path}");
        }
        assert_eq!(ask("/%E0%A4%A", &[]), Route::Invalid);
        assert_eq!(ask("/llms.txt", &[]), Route::File { name: "llms.txt", language: config.default_language.clone() });
        assert_eq!(ask("/about", &[]), Route::Page);
        assert_eq!(ask("/none/llms.txt", &[]), Route::Page);
    }

    #[test]
    fn a_redirect_stays_on_this_site() {
        let moved = |to: &str| Route::Redirect { to: to.into(), status: StatusCode::PERMANENT_REDIRECT };
        assert_eq!(ask("/about/?a=1", &[]), moved("/about?a=1"));
        for path in ["//evil.example/", "//evil.example/x"] {
            assert_eq!(ask(path, &[]), Route::Invalid, "{path}");
        }
        let config = test_config(&[]);
        if config.languages.len() > 1 {
            let prefix = &config.default_language;
            assert_eq!(ask(&format!("/{prefix}/about"), &[]), moved("/about"));
            assert_eq!(ask(&format!("/{prefix}//evil.example/x"), &[]), moved("/evil.example/x"));
        }
    }

    #[test]
    fn the_homepage_follows_the_browser_language_only_on_arrival() {
        let config = test_config(&[]);
        let Some(other) = config.public_languages().nth(1).map(|language| &language.id) else { return };
        let languages = format!("{other}-XX,{};q=0.5", config.default_language);
        let header = ("accept-language", languages.as_str());
        assert_eq!(
            ask("/?a=1", &[header]),
            Route::Redirect { to: format!("/{other}?a=1"), status: StatusCode::TEMPORARY_REDIRECT }
        );
        assert_eq!(ask("/", &[header, ("sec-fetch-site", "same-origin")]), Route::Page);
        assert_eq!(ask("/about", &[header]), Route::Page);
    }

    #[test]
    fn the_best_language_wins_not_the_first() {
        for (header, available, best) in [
            ("fr;q=0.9, it;q=0.8, en;q=0.2", ["en", "it", "x"], Some("it")),
            ("sr-Latn-RS", ["en", "sr", "sr-Latn"], Some("sr-Latn")),
            ("sr-RS", ["en", "sr-Latn", "x"], Some("sr-Latn")),
            ("de", ["en", "it", "x"], None),
            ("*", ["en", "it", "x"], None),
        ] {
            assert_eq!(preferred_language(Some(header), &available), best, "{header}");
        }
        assert_eq!(preferred_language(None, &["en"]), None);
    }
}
