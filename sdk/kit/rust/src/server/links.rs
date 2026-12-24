use super::content::Link;

/// The address of a link, or None when its page is not published.
pub fn link_href(link: &Link) -> Option<String> {
    let filled = |value: &Option<String>| value.clone().filter(|value| !value.is_empty());
    match link.kind.as_str() {
        "url" => filled(&link.url).filter(|url| {
            let start = url.split_once("://").map_or("", |(scheme, _)| scheme);
            start.eq_ignore_ascii_case("https") || start.eq_ignore_ascii_case("http")
        }),
        "email" => filled(&link.email).map(|email| format!("mailto:{email}")),
        "phone" => filled(&link.phone).map(|phone| {
            let digits: String = phone.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
            format!("tel:{digits}")
        }),
        "file" => filled(&link.file),
        _ => filled(&link.path).map(|path| match filled(&link.anchor) {
            Some(anchor) => format!("{path}#{anchor}"),
            None => path,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_link_leads_only_where_a_link_may_lead() {
        let href = |kind: &str, url: &str| {
            let some = Some(url.to_owned());
            let link =
                Link { kind: kind.into(), url: some.clone(), phone: some.clone(), path: some, ..Link::default() };
            link_href(&link)
        };
        assert_eq!(href("url", "javascript:alert(1)"), None);
        assert_eq!(href("url", "HTTPS://example.com"), Some("HTTPS://example.com".into()));
        assert_eq!(href("phone", "+39 (055) 12-34"), Some("tel:+390551234".into()));
        assert_eq!(href("page", "/about"), Some("/about".into()));
        assert_eq!(link_href(&Link { kind: "page".into(), ..Link::default() }), None);
    }
}
