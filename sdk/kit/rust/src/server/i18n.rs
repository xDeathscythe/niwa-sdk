//! Dates, country names and prices in the language of the page.
use icu::{
    datetime::{DateTimeFormatter, fieldsets::YMD, input::Date},
    locale::names::RegionDisplayName,
};
use jiff::{Timestamp, civil, tz::TimeZone};

use super::config::Config;

/// A date or a date with time from Sanity, in UTC.
pub fn moment(text: &str) -> Option<civil::DateTime> {
    let time = text.parse::<Timestamp>().map(|time| time.to_zoned_datetime(TimeZone::UTC).datetime());
    time.or_else(|_| text.parse::<civil::Date>().map(Into::into)).ok()
}

/// "October 12, 2026" in the way of the language. A text that is not a date stays as it is.
pub fn format_date(config: &Config, text: &str, language: &str) -> String {
    let format = || {
        let time = moment(text)?;
        let date = Date::try_new_iso(time.year().into(), time.month() as u8, time.day() as u8).ok()?;
        let formatter = DateTimeFormatter::try_new(config.locales.get(language)?.into(), YMD::long()).ok()?;
        Some(formatter.format(&date).to_string())
    };
    format().unwrap_or_else(|| text.to_owned())
}

/// The Studio stores a country code, and the reader sees its name. Another text stays as it is.
pub fn country_name(config: &Config, code: &str, language: &str) -> String {
    let is_code = code.len() == 2 && code.chars().all(|c| c.is_ascii_uppercase());
    match (config.locales.get(language), code.parse()) {
        (Some(locale), Ok(region)) if is_code => {
            RegionDisplayName::new_light_with_fallback(locale.into(), region).to_string()
        }
        _ => code.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::{super::config::test_config, *};

    #[test]
    fn dates_and_countries_follow_the_language() {
        let config = test_config(&[]);
        if config.has_language("en") {
            assert_eq!(format_date(&config, "2026-10-12T23:30:00Z", "en"), "October 12, 2026");
            assert_eq!(format_date(&config, "2026-01-01", "en"), "January 1, 2026");
            assert_eq!(country_name(&config, "IT", "en"), "Italy");
        }
        if config.has_language("it") {
            assert_eq!(format_date(&config, "2026-10-12T08:00:00Z", "it"), "12 ottobre 2026");
            assert_eq!(country_name(&config, "IT", "it"), "Italia");
        }
        assert_eq!(format_date(&config, "soon", "en"), "soon");
        assert_eq!(country_name(&config, "Italy", "en"), "Italy");
    }
}
