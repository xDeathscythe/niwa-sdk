//! Portable Text as HTML. Only the tags in this file can come out, and every text is escaped.
//! Images and videos stay data, because templates/media.html renders them.
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{content::Link, links::link_href};

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Span {
    pub text: String,
    pub marks: Vec<String>,
}

#[derive(Deserialize)]
pub struct Mark {
    #[serde(rename = "_key")]
    pub key: String,
    #[serde(flatten)]
    pub link: Link,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Block {
    pub style: String,
    pub list_item: Option<String>,
    pub level: Option<usize>,
    pub children: Vec<Span>,
    pub mark_defs: Vec<Mark>,
}

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Part {
    Html(String),
    Media(Value),
}

pub fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

const DECORATORS: [(&str, &str); 5] =
    [("strong", "strong"), ("em", "em"), ("code", "code"), ("underline", "u"), ("strike-through", "s")];

/// The opening and closing tag of a mark. A link without a published page keeps its text.
fn tags(block: &Block, mark: &str) -> (String, &'static str) {
    if let Some((_, tag)) = DECORATORS.iter().find(|(name, _)| *name == mark) {
        return (format!("<{tag}>"), tag);
    }
    let link = block.mark_defs.iter().find(|item| item.key == mark).map(|item| &item.link);
    match link.and_then(|link| Some((link, link_href(link)?))) {
        Some((link, href)) => {
            let target = if link.new_tab { " target=\"_blank\" rel=\"noopener\"" } else { "" };
            (format!("<a href=\"{}\"{target}>", escape(&href)), "a")
        }
        None => ("<span>".into(), "span"),
    }
}

fn close(html: &mut String, open: &mut Vec<(&str, &str)>, keep: usize) {
    for (_, tag) in open.drain(keep..).rev() {
        html.push_str(&format!("</{tag}>"));
    }
}

/// The text of a block. A mark that several spans share opens once, so a link with a bold word is one link.
fn spans(block: &Block) -> String {
    let mut html = String::new();
    let mut open: Vec<(&str, &str)> = Vec::new();
    for (index, span) in block.children.iter().enumerate() {
        let run = |mark: &String| block.children[index..].iter().take_while(|next| next.marks.contains(mark)).count();
        let rank = |mark: &String| DECORATORS.iter().position(|(name, _)| name == mark).map_or(0, |rank| rank + 1);
        let mut marks: Vec<&String> = span.marks.iter().collect();
        marks.sort_by_key(|mark| (std::cmp::Reverse(run(mark)), rank(mark)));
        marks.dedup();
        let keep = open.iter().take_while(|(mark, _)| marks.iter().any(|wanted| wanted == mark)).count();
        close(&mut html, &mut open, keep);
        for mark in marks {
            if open.iter().all(|(name, _)| name != mark) {
                let (start, tag) = tags(block, mark);
                html.push_str(&start);
                open.push((mark, tag));
            }
        }
        html.push_str(&escape(&span.text).replace('\n', "<br>"));
    }
    close(&mut html, &mut open, 0);
    html
}

fn in_tag(block: &Block) -> String {
    let tag = match block.style.as_str() {
        tag @ ("h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "blockquote") => tag,
        _ => "p",
    };
    format!("<{tag}>{}</{tag}>", spans(block))
}

#[derive(Default)]
struct Writer {
    parts: Vec<Part>,
    html: String,
    /// The lists that are open, from the outside in.
    lists: Vec<&'static str>,
}

impl Writer {
    fn close_lists(&mut self, keep: usize) {
        for tag in self.lists.drain(keep..).rev() {
            self.html.push_str(&format!("</li></{tag}>"));
        }
    }

    fn list_item(&mut self, block: &Block, kind: &str) {
        let tag = if kind == "number" { "ol" } else { "ul" };
        let level = block.level.unwrap_or(1).clamp(1, 10);
        self.close_lists(level.min(self.lists.len()));
        if self.lists.len() == level && self.lists.last() != Some(&tag) {
            self.close_lists(level - 1);
        }
        if self.lists.len() == level {
            self.html.push_str("</li><li>");
        }
        while self.lists.len() < level {
            self.html.push_str(&format!("<{tag}><li>"));
            self.lists.push(tag);
        }
        let plain = block.style.is_empty() || block.style == "normal";
        self.html.push_str(&if plain { spans(block) } else { in_tag(block) });
    }

    fn end_html(&mut self) {
        self.close_lists(0);
        if !self.html.is_empty() {
            self.parts.push(Part::Html(std::mem::take(&mut self.html)));
        }
    }
}

pub fn rich_text_parts(blocks: &[Value]) -> Vec<Part> {
    let mut writer = Writer::default();
    for value in blocks {
        if value["_type"] == "media" {
            writer.end_html();
            writer.parts.push(Part::Media(value.clone()));
        } else if let Ok(block) = Block::deserialize(value) {
            if let Some(kind) = &block.list_item {
                writer.list_item(&block, kind);
            } else {
                writer.close_lists(0);
                writer.html.push_str(&in_tag(&block));
            }
        }
    }
    writer.end_html();
    writer.parts
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn html(blocks: Value) -> String {
        let parts = rich_text_parts(blocks.as_array().unwrap());
        parts.into_iter().map(|part| if let Part::Html(html) = part { html } else { "[media]".into() }).collect()
    }

    #[test]
    fn marks_nest_and_text_is_escaped() {
        let blocks = json!([{ "_type": "block", "style": "h2",
            "markDefs": [{ "_key": "a", "_type": "textLink", "kind": "url", "url": "https://x.example/?a&\"" },
                { "_key": "gone", "_type": "textLink", "kind": "page" }],
            "children": [{ "text": "see ", "marks": ["a"] }, { "text": "<this>\nnow", "marks": ["strong", "a"] },
                { "text": " or ", "marks": [] }, { "text": "that", "marks": ["gone"] }] }]);
        assert_eq!(
            html(blocks),
            "<h2><a href=\"https://x.example/?a&amp;&quot;\">see <strong>&lt;this&gt;<br>now</strong></a> or <span>that</span></h2>"
        );
    }

    #[test]
    fn lists_nest_and_end_before_an_image() {
        let item = |text: &str, kind: &str, level: usize| json!({ "_type": "block", "style": "normal", "listItem": kind, "level": level, "children": [{ "text": text }] });
        let blocks = json!([item("a", "bullet", 1), item("b", "bullet", 2), item("c", "bullet", 1),
            item("d", "number", 1), { "_type": "media", "kind": "image" }, item("e", "bullet", 2)]);
        assert_eq!(
            html(blocks),
            "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li></ol>[media]<ul><li><ul><li>e</li></ul></li></ul>"
        );
    }
}
