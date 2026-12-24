//! Turns a page into Markdown. It reads field names, not section types, so a new section that uses
//! the field factories appears here without a change.
use serde::Deserialize;
use serde_json::Value;

use super::{
    config::Config,
    content::{Link, Page, Picture, Site},
    i18n::format_date,
    links::link_href,
    rich_text::Block,
};

fn escape_text(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for c in text.chars() {
        if "\\`*_[]<>".contains(c) {
            escaped.push('\\');
        }
        escaped.push(c);
    }
    escaped
}

/// White space becomes single spaces.
pub fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn line(text: &str) -> String {
    escape_text(&one_line(text))
}

fn filled(parts: impl IntoIterator<Item = String>, separator: &str) -> String {
    parts.into_iter().filter(|part| !part.is_empty()).collect::<Vec<_>>().join(separator)
}

fn markdown_link(config: &Config, value: &Value) -> String {
    let link = Link::deserialize(value).unwrap_or_default();
    match link_href(&link) {
        Some(href) if !link.label.is_empty() => format!("[{}]({})", line(&link.label), config.full(&href)),
        _ => String::new(),
    }
}

fn image(config: &Config, value: &Value) -> String {
    let picture = Picture::deserialize(value).unwrap_or_default();
    match picture.asset {
        Some(asset) if !picture.alt.is_empty() => {
            format!("![{}]({})", line(&picture.alt), config.full(&asset.url))
        }
        _ => String::new(),
    }
}

fn spans(config: &Config, block: &Block) -> String {
    let span = |text: &str, marks: &[String]| {
        let core = text.trim();
        if core.is_empty() {
            return text.to_owned();
        }
        let has = |mark: &str| marks.iter().any(|name| name == mark);
        let mut result = if has("code") { format!("`{}`", core.replace('`', "'")) } else { escape_text(core) };
        if has("strong") {
            result = format!("**{result}**");
        }
        if has("em") {
            result = format!("*{result}*");
        }
        let link = block.mark_defs.iter().find(|mark| marks.contains(&mark.key));
        if let Some(href) = link.and_then(|mark| link_href(&mark.link)) {
            result = format!("[{result}]({})", config.full(&href));
        }
        text.replacen(core, &result, 1)
    };
    let text: String = block.children.iter().map(|child| span(&child.text, &child.marks)).collect();
    text.replace('\n', "  \n")
}

/// Rich text as Markdown. `deeper` moves headings down when the text sits under another heading.
pub fn rich_text(config: &Config, blocks: &[Value], deeper: usize) -> String {
    let mut lines: Vec<String> = Vec::new();
    let mut number = 0;
    let mut list = String::new();
    for value in blocks {
        if value["_type"] == "media" {
            lines.push(image(config, &value["image"]));
            number = 0;
            list.clear();
            continue;
        }
        let block = Block::deserialize(value).unwrap_or_default();
        let text = spans(config, &block);
        if let Some(kind) = &block.list_item {
            number = if kind == "number" { number + 1 } else { 0 };
            let marker = if kind == "number" { format!("{number}.") } else { "-".into() };
            let level = block.level.unwrap_or(1);
            let row = format!("{}{marker} {text}", "  ".repeat(level.saturating_sub(1)));
            // Bullets and numbers on the first level are two lists.
            match lines.last_mut() {
                Some(last) if !list.is_empty() && (level > 1 || list == *kind) => {
                    last.push('\n');
                    last.push_str(&row);
                }
                _ => lines.push(row),
            }
            if level == 1 || list.is_empty() {
                list.clone_from(kind);
            }
            continue;
        }
        list.clear();
        number = 0;
        if text.trim().is_empty() {
            continue;
        }
        let heading = block.style.strip_prefix('h').and_then(|level| level.parse::<usize>().ok());
        lines.push(match heading {
            Some(level) => format!("{} {text}", "#".repeat((level + deeper).min(6))),
            None if block.style == "blockquote" => format!("> {}", text.replace('\n', "\n> ")),
            None => text,
        });
    }
    filled(lines, "\n\n")
}

pub fn plain_text(blocks: &[Value]) -> String {
    let text = |value: &Value| {
        let block = Block::deserialize(value).unwrap_or_default();
        block.children.into_iter().map(|span| span.text).collect::<String>()
    };
    filled(blocks.iter().map(text), "\n")
}

fn list<'a>(value: &'a Value, name: &str) -> &'a [Value] {
    value[name].as_array().map_or(&[], Vec::as_slice)
}

/// One section or item, from the names of its fields.
fn fields(config: &Config, value: &Value, level: usize) -> String {
    let text = |name: &str| line(value[name].as_str().unwrap_or_default());
    let mut parts = Vec::new();
    let title = [text("heading"), text("question")].into_iter().find(|title| !title.is_empty());
    if let Some(title) = &title {
        parts.push(format!("{} {title}", "#".repeat(level)));
    }
    if !text("value").is_empty() {
        parts.push(format!("**{}** {}", text("value"), text("label")));
    }
    if !text("quote").is_empty() {
        let person = filled([text("person"), text("position")], ", ");
        let from = if person.is_empty() { person } else { format!("\n>\n> {person}") };
        parts.push(format!("> {}{from}", text("quote")));
    }
    parts.extend([text("text"), text("excerpt")]);
    parts.extend([value, &value["image"], &value["media"]["image"]].map(|picture| image(config, picture)));
    parts.push(text("caption"));
    parts.push(rich_text(config, list(value, "body"), level - 1));
    parts.push(filled(list(value, "links").iter().map(|link| markdown_link(config, link)), " · "));
    parts.push(markdown_link(config, &value["link"]));
    let below = if title.is_some() { level + 1 } else { level };
    parts.extend(list(value, "items").iter().map(|item| fields(config, item, below)));
    parts.push(article_list(config, list(value, "articles")));
    filled(parts, "\n\n")
}

fn article_list(config: &Config, articles: &[Value]) -> String {
    let row = |article: &Value| {
        let text = |name: &str| article[name].as_str().unwrap_or_default();
        let excerpt = line(text("excerpt"));
        let about = if excerpt.is_empty() { excerpt } else { format!(": {excerpt}") };
        format!("- [{}]({}){about}", line(text("title")), config.absolute(text("path")))
    };
    filled(articles.iter().map(row), "\n")
}

pub fn page_markdown(config: &Config, page: &Page, site: &Site) -> String {
    let date = |date: &Option<String>| date.as_ref().map(|date| format_date(config, date, &page.language));
    let about = page.seo.meta_description.as_ref();
    let mut facts = Vec::new();
    // kit:blog
    let about = about.or(page.excerpt.as_ref());
    if let Some(author) = &page.author {
        facts.push(format!("{} {}", config.word(&page.language, "by"), line(&author.name)));
    }
    facts.extend(date(&page.published_at));
    // /kit:blog
    facts.extend(date(&page.valid_from).map(|date| format!("{} {date}", config.word(&page.language, "validFrom"))));
    let mut parts = vec![format!("# {}", line(&page.title))];
    parts.extend(about.or(page.text.as_ref()).map(|about| format!("> {}", line(about))));
    parts.push(facts.join(" · "));
    parts.extend(page.sections.iter().map(|section| fields(config, section, 2)));
    parts.push(rich_text(config, &page.body, 0));
    // kit:blog
    parts.push(article_list(config, &page.articles));
    // /kit:blog
    parts.push(format!("---\n\n{}: {}", line(&site.name), config.absolute(&page.path)));
    filled(parts, "\n\n") + "\n"
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{super::config::test_config, *};

    #[test]
    fn content_cannot_leave_its_place() {
        let config = test_config(&[]);
        let block = |text: &str, marks: &[&str]| {
            let blocks =
                json!([{ "_type": "block", "style": "normal", "children": [{ "text": text, "marks": marks }] }]);
            rich_text(&config, blocks.as_array().unwrap(), 0)
        };
        assert_eq!(block("[x](javascript:1) <b>", &[]), "\\[x\\](javascript:1) \\<b\\>");
        assert_eq!(block(" bold ", &["strong"]), " **bold** ");
    }

    #[test]
    fn a_page_is_made_from_the_names_of_its_fields() {
        let config = test_config(&[("SITE_URL", "https://www.example.com/")]);
        let page: Page = serde_json::from_value(json!({
            "title": "Care *", "path": "/care", "language": config.default_language, "text": "All about care",
            "sections": [{ "_type": "anything", "heading": "Numbers", "items": [{ "value": "12", "label": "years" }] },
                { "_type": "questions", "heading": "Ask", "items": [{ "question": "Why?", "body": [
                    { "_type": "block", "style": "h2", "children": [{ "text": "So" }] }] }] },
                { "links": [{ "kind": "page", "path": "/a", "label": "A" }, { "kind": "page", "label": "Gone" }] }]
        }))
        .unwrap();
        let site = Site { name: "Studio".into(), ..Site::default() };
        assert_eq!(
            page_markdown(&config, &page, &site),
            "# Care \\*\n\n> All about care\n\n## Numbers\n\n**12** years\n\n## Ask\n\n### Why?\n\n#### So\n\n\
             [A](https://www.example.com/a)\n\n---\n\nStudio: https://www.example.com/care\n"
        );
    }
}
