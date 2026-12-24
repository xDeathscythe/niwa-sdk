//! What search engines and link previews read.
use serde::Serialize;
use serde_json::{Value, json};

use super::{
    config::Config,
    content::{Page, Picture, Site, Translation},
    image::{ShareImage, share_image},
    markdown::plain_text,
};

#[derive(Serialize, Debug, PartialEq)]
pub struct Alternate {
    pub language: String,
    pub url: String,
}

/// Addresses of a page in every language. Empty on a site with one language.
pub fn alternates(config: &Config, all: &[Translation]) -> Vec<Alternate> {
    let public = |item: &&Translation| config.public_languages().any(|language| language.id == item.language);
    let translations: Vec<_> = all.iter().filter(public).collect();
    if translations.len() < 2 {
        return Vec::new();
    }
    let fallback = translations.iter().find(|item| item.language == config.default_language);
    let fallback = fallback.map(|item| ("x-default", &item.path));
    let every = translations.iter().map(|item| (item.language.as_str(), &item.path));
    every
        .chain(fallback)
        .map(|(language, path)| Alternate { language: language.into(), url: config.absolute(path) })
        .collect()
}

/// templates/head.html prints it.
#[derive(Serialize)]
pub struct PageSeo {
    pub title: String,
    pub description: String,
    pub canonical: String,
    pub index: bool,
    pub alternates: Vec<Alternate>,
    pub locale: String,
    #[serde(rename = "type")]
    pub kind: &'static str,
    pub image: Option<ShareImage>,
    pub markdown: Option<String>,
}

pub fn page_seo(config: &Config, page: &Page, site: &Site) -> PageSeo {
    let description = page.seo.meta_description.as_ref();
    let mut pictures: Vec<Option<&Picture>> = vec![page.seo.share_image.as_ref()];
    let kind = "website";
    // kit:blog
    let description = description.or(page.excerpt.as_ref());
    pictures.push(page.cover.as_ref());
    let kind = if page.kind == "article" { "article" } else { kind };
    // /kit:blog
    pictures.push(site.share_image.as_ref());
    let markdown = if page.path == "/" { "/index.md".into() } else { format!("{}.md", page.path) };
    let locale = config.languages.iter().find(|language| language.id == page.language);
    PageSeo {
        title: page.seo.meta_title.clone().unwrap_or_else(|| format!("{} | {}", page.title, site.name)),
        description: description.or(page.text.as_ref()).unwrap_or(&site.meta_description).clone(),
        canonical: config.absolute(&page.path),
        index: config.indexable() && !page.seo.no_index,
        alternates: alternates(config, &page.translations),
        locale: locale.map_or(&page.language, |language| &language.locale).clone(),
        kind,
        image: pictures.into_iter().find_map(|picture| share_image(config, picture)),
        markdown: (page.serve_markdown != Some(false)).then(|| config.absolute(&markdown)),
    }
}

/// Structured data. It repeats what the page shows and adds nothing a reader cannot see.
pub fn structured_data(config: &Config, page: &Page, site: &Site) -> Value {
    let origin = &config.origin;
    let url = config.absolute(&page.path);
    let seo = page_seo(config, page, site);
    let home = config.home_path(&page.language);
    let organization = json!({ "@id": format!("{origin}/#organization") });
    let website = json!({ "@id": format!("{origin}/#website") });

    let mut business = json!({
        "@type": "Organization", "@id": organization["@id"], "name": site.name, "url": origin,
    });
    let logo = site.logo.as_ref().and_then(|logo| logo.asset.as_ref()).map(|asset| config.full(&asset.url));
    for (name, value) in [("logo", &logo), ("email", &site.email), ("telephone", &site.phone)] {
        if let Some(value) = value {
            business[name] = json!(value);
        }
    }
    if !site.profiles.is_empty() {
        business["sameAs"] = json!(site.profiles);
    }
    let address = &site.address;
    let lines = [
        ("streetAddress", &address.street),
        ("postalCode", &address.postal_code),
        ("addressLocality", &address.city),
        ("addressCountry", &address.country),
    ];
    if lines.iter().any(|(_, line)| line.is_some()) {
        business["address"] = json!({ "@type": "PostalAddress" });
        for (name, line) in lines {
            if let Some(line) = line {
                business["address"][name] = json!(line);
            }
        }
    }

    let mut graph = vec![
        business,
        json!({
            "@type": "WebSite", "@id": website["@id"], "url": origin, "name": site.name, "publisher": organization,
        }),
        json!({
            "@type": "WebPage", "@id": url, "url": url, "name": page.title, "description": seo.description,
            "inLanguage": page.language, "dateModified": page.updated_at, "isPartOf": website,
        }),
    ];
    if page.path != home {
        let mut trail = vec![(&site.name, &home)];
        // kit:blog
        trail.extend(page.index.as_ref().map(|index| (&index.title, &index.path)));
        // /kit:blog
        trail.push((&page.title, &page.path));
        let step = |(index, (name, path)): (usize, &(&String, &String))| json!({ "@type": "ListItem", "position": index + 1, "name": name, "item": config.absolute(path) });
        let steps: Vec<_> = trail.iter().enumerate().map(step).collect();
        graph.push(json!({ "@type": "BreadcrumbList", "itemListElement": steps }));
    }
    // kit:blog
    if page.kind == "article" {
        let mut article = json!({
            "@type": "BlogPosting", "headline": page.title, "description": page.excerpt,
            "inLanguage": page.language, "datePublished": page.published_at, "dateModified": page.updated_at,
            "mainEntityOfPage": { "@id": url }, "publisher": organization,
        });
        if let Some(image) = &seo.image {
            article["image"] = json!(image.url);
        }
        if let Some(author) = &page.author {
            article["author"] = json!({ "@type": "Person", "name": author.name });
            if let Some(url) = &author.url {
                article["author"]["url"] = json!(url);
            }
        }
        graph.push(article);
    }
    // /kit:blog
    let questions = page.sections.iter().filter(|section| section["_type"] == "questions");
    let questions: Vec<_> = questions
        .filter_map(|section| section["items"].as_array())
        .flatten()
        .map(|item| {
            let answer = plain_text(item["body"].as_array().map_or(&[], Vec::as_slice));
            json!({
                "@type": "Question", "name": item["question"],
                "acceptedAnswer": { "@type": "Answer", "text": answer },
            })
        })
        .collect();
    if !questions.is_empty() {
        graph.push(json!({ "@type": "FAQPage", "@id": format!("{url}#questions"), "mainEntity": questions }));
    }
    json!({ "@context": "https://schema.org", "@graph": graph })
}

/// JSON for a script element. A closing tag inside the content cannot end the script.
pub fn json_for_script(value: &Value) -> String {
    value.to_string().replace('<', "\\u003c")
}

#[cfg(test)]
mod tests {
    use super::{super::config::test_config, *};

    #[test]
    fn languages_point_at_each_other_and_one_language_alone_at_nothing() {
        let config = test_config(&[]);
        let at = |language: &str, path: &str| Translation { language: language.into(), path: path.into() };
        let public: Vec<_> = config.public_languages().map(|language| language.id.as_str()).collect();
        if let [first, second, ..] = public[..] {
            let all = [at(first, "/about"), at(second, "/x"), at("not-public", "/not-public")];
            let list = alternates(&config, &all);
            let languages: Vec<_> = list.iter().map(|item| item.language.as_str()).collect();
            assert_eq!(languages, [first, second, "x-default"]);
        }
        assert_eq!(alternates(&config, &[at(public[0], "/about")]), []);
    }

    #[test]
    fn every_page_has_a_title_a_description_and_structured_data() {
        let config = test_config(&[("SITE_URL", "https://www.example.com")]);
        let page: Page = serde_json::from_value(json!({
            "_type": "page", "title": "About", "path": "/about", "language": config.default_language,
            "sections": [{ "_type": "questions", "items": [{ "question": "How </script>?", "body": [
                { "_type": "block", "children": [{ "text": "So" }] }] }] }]
        }))
        .unwrap();
        let site = Site { name: "Studio".into(), meta_description: "Gardens".into(), ..Site::default() };
        let seo = page_seo(&config, &page, &site);
        assert_eq!((seo.title.as_str(), seo.description.as_str()), ("About | Studio", "Gardens"));
        assert_eq!(seo.canonical, "https://www.example.com/about");
        assert_eq!(seo.markdown.as_deref(), Some("https://www.example.com/about.md"));
        let data = structured_data(&config, &page, &site);
        assert_eq!(data["@graph"].as_array().unwrap().len(), 5);
        assert_eq!(data["@graph"][4]["mainEntity"][0]["acceptedAnswer"]["text"], "So");
        assert!(!json_for_script(&data).contains("</script"));
    }

    #[test]
    fn a_copy_with_a_password_stays_out_of_search_engines() {
        let config = test_config(&[("SITE_PASSWORD", "a:b")]);
        assert!(!page_seo(&config, &Page::default(), &Site::default()).index);
    }
}
