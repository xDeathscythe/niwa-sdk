//! Niwa: the live catalog in the "offers" section. templates/shell.html adds the chat.
use std::time::Duration;

use icu::{
    decimal::{DecimalFormatter, input::Decimal},
    experimental::dimension::currency::formatter::CurrencyFormatter,
};
use serde::{Deserialize, Serialize};
use url::Url;

use super::{App, config::Config};

#[derive(Serialize)]
pub struct Offer {
    title: String,
    price: String,
    image: Option<String>,
    alt: String,
    url: String,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Product {
    id: String,
    title: String,
    price: i64,
    image: String,
    image_alt: String,
    url: String,
    variant: Option<Variant>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Variant {
    group_id: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Merchant {
    currency: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Catalog {
    store: Merchant,
    products: Vec<Product>,
}

/// Public offers of the store. Empty when Niwa does not answer: the page is made either way.
pub async fn get_offers(app: &App, language: &str) -> Vec<Offer> {
    let Some(niwa) = &app.config.niwa else { return Vec::new() };
    let url = format!("{}/api/stores/{}", niwa.base, niwa.store);
    // Five minutes: prices change without a publish in Sanity.
    let answer = app.loader.fetch_json(&url, Duration::from_secs(300)).await;
    match answer.and_then(|answer| Ok(Catalog::deserialize(&*answer)?)) {
        Ok(catalog) => read_offers(&app.config, catalog, language),
        Err(error) => {
            eprintln!("Niwa offers: {error}");
            Vec::new()
        }
    }
}

// Niwa keeps amounts in the unit that Stripe charges. Language data disagrees with it for some
// currencies (it writes RSD without decimals), so the number of decimals is never taken from there.
const NO_DECIMALS: &str = "BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF";
const THREE_DECIMALS: &str = "BHD IQD JOD KWD LYD OMR TND";

fn digits(currency: &str) -> i16 {
    let listed = |list: &str| list.split(' ').any(|code| code == currency);
    if listed(NO_DECIMALS) {
        0
    } else if listed(THREE_DECIMALS) {
        3
    } else {
        2
    }
}

/// One price, or the lowest and the highest.
fn price_of(config: &Config, amounts: &[i64], currency: &str, language: &str) -> Option<String> {
    let locale = config.locales.get(language)?;
    let range = &config.languages.iter().find(|item| item.id == language)?.range;
    let numbers = DecimalFormatter::try_new(locale.into(), Default::default()).ok()?;
    let symbols = CurrencyFormatter::try_new_symbol(locale.into(), currency.parse().ok()?, Default::default()).ok()?;

    // The library also chooses the decimals, so it only shows what stands before and after a number.
    let sample = symbols.format_fixed_decimal(&Decimal::from(1)).to_string();
    let before = sample.split(char::is_numeric).next()?;
    let after = sample.rsplit(char::is_numeric).next()?;

    let digits = digits(currency);
    let whole = amounts.iter().all(|amount| amount % 10_i64.pow(digits.unsigned_abs().into()) == 0);
    let number = |amount: i64| {
        let mut value = Decimal::from(amount);
        value.multiply_pow10(-digits);
        if whole {
            value.trim_end_if_integer();
        }
        numbers.format(&value).to_string()
    };
    let (low, high) = (*amounts.iter().min()?, *amounts.iter().max()?);
    Some(if low == high {
        format!("{before}{}{after}", number(low))
    } else if before.chars().chain(after.chars()).count() > 1 {
        format!("{before}{}{range}{}{after}", number(low), number(high))
    } else {
        // Browsers repeat a symbol of one character: "€20 – €30", but "RSD 20–30".
        format!("{before}{}{after} {} {before}{}{after}", number(low), range.trim(), number(high))
    })
}

fn is_web_address(url: &str) -> bool {
    let local = ["http://localhost", "http://127.0.0.1"].iter().any(|start| url.starts_with(start));
    (url.starts_with("https://") || local) && Url::parse(url).is_ok()
}

/// Variants of one product become one card with the range of their prices.
fn read_offers(config: &Config, catalog: Catalog, language: &str) -> Vec<Offer> {
    let mut groups: Vec<(String, Vec<Product>)> = Vec::new();
    for product in catalog.products {
        let id = product.variant.as_ref().map_or(&product.id, |variant| &variant.group_id).clone();
        match groups.iter_mut().find(|(group, _)| *group == id) {
            Some((_, products)) => products.push(product),
            None => groups.push((id, vec![product])),
        }
    }
    let offers = groups.into_iter().filter_map(|(_, products)| {
        let amounts: Vec<_> = products.iter().map(|product| product.price).collect();
        let first = products.into_iter().next().filter(|first| is_web_address(&first.url))?;
        Some(Offer {
            price: price_of(config, &amounts, &catalog.store.currency, language)?,
            title: first.title,
            image: Some(first.image).filter(|image| !image.is_empty()),
            alt: first.image_alt,
            url: first.url,
        })
    });
    offers.collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{super::config::test_config, *};

    fn offers(currency: &str, prices: &[i64], url: &str, language: &str) -> Vec<String> {
        let product = |price: &i64| json!({ "id": price.to_string(), "title": "Bowl", "price": price, "url": url, "variant": { "groupId": "bowl" } });
        let products: Vec<_> = prices.iter().map(product).collect();
        let catalog = json!({ "store": { "currency": currency }, "products": products });
        let offers = read_offers(&test_config(&[]), serde_json::from_value(catalog).unwrap(), language);
        offers.into_iter().map(|offer| offer.price.replace('\u{a0}', " ")).collect()
    }

    #[test]
    fn offers_keep_the_price_the_shop_charges() {
        let config = test_config(&[]);
        let shop = "https://shop.example/bowl";
        if config.has_language("en") {
            for (currency, prices, text) in [
                ("EUR", &[3250][..], "€32.50"),
                ("JPY", &[1500], "¥1,500"),
                // Language data alone would show 150,000 dinars here.
                ("RSD", &[150_000], "RSD 1,500"),
                ("EUR", &[2000, 3000], "€20 – €30"),
                ("RSD", &[150_000, 240_050], "RSD 1,500.00–2,400.50"),
            ] {
                assert_eq!(offers(currency, prices, shop, "en"), [text]);
            }
        }
        if config.has_language("it") {
            assert_eq!(offers("EUR", &[2000, 3000], shop, "it"), ["20-30 €"]);
        }
        let language = &config.default_language;
        assert!(offers("EUR", &[1], "javascript:alert(1)", language).is_empty());
        assert!(offers("", &[1], shop, language).is_empty());
    }
}
