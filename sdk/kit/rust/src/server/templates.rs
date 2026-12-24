//! The functions that templates/ can call. The Python edition of the kit has the same ones.
use std::sync::Arc;

use minijinja::{
    AutoEscape, Environment, UndefinedBehavior, Value, escape_formatter, path_loader, syntax::SyntaxConfig,
    value::Serde,
};

use super::{
    config::Config,
    content::{Link, Picture},
    i18n, image, links, rich_text,
};

pub fn environment(config: Arc<Config>) -> Result<Environment<'static>, minijinja::Error> {
    let syntax = SyntaxConfig::builder().trim_blocks(true).lstrip_blocks(true).build()?;
    let mut environment = Environment::new();
    environment.set_loader(path_loader("templates"));
    // A change of a template shows at once.
    environment.set_auto_reload(config.dev);
    environment.set_syntax(syntax);
    // Empty values print nothing. The default escaping also changes every slash of an address.
    environment.set_formatter(|output, state, value| match value.as_str() {
        _ if value.is_none() => Ok(()),
        Some(text) if !value.is_safe() && matches!(state.auto_escape(), AutoEscape::Html) => {
            Ok(output.write_str(&rich_text::escape(text))?)
        }
        _ => escape_formatter(output, state, value),
    });
    // An editor can leave a field empty, and `page.author.name` is then empty too.
    environment.set_undefined_behavior(UndefinedBehavior::Chainable);

    environment.add_function("link_href", |link: Serde<Link>| links::link_href(&link.0));
    environment.add_function("rich_text_parts", |blocks: Serde<Vec<serde_json::Value>>| {
        Value::from(Serde(rich_text::rich_text_parts(&blocks.0)))
    });
    let shared = config.clone();
    environment.add_function("picture_source", move |picture: Serde<Option<Picture>>, ratio: Option<f64>| {
        Value::from(Serde(picture.0.and_then(|picture| image::image_source(&shared, &picture, ratio))))
    });
    let shared = config.clone();
    environment
        .add_function("format_date", move |date: &str, language: &str| i18n::format_date(&shared, date, language));
    environment.add_function("country_name", move |code: Option<&str>, language: &str| {
        code.map(|code| i18n::country_name(&config, code, language))
    });
    Ok(environment)
}
