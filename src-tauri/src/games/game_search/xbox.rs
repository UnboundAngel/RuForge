//! Microsoft Store catalog shapes and the mapping from a catalog product to game details.

use serde::Deserialize;

use super::{https_only, GameDetails, GameScreenshot};

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxSuggest {
    #[serde(default)]
    pub(super) results: Vec<XboxSuggestGroup>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxSuggestGroup {
    #[serde(default)]
    pub(super) products: Vec<XboxSuggestProduct>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxSuggestProduct {
    #[serde(default)]
    pub(super) product_id: String,
    #[serde(rename = "Type", default)]
    pub(super) kind: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxProducts {
    #[serde(default)]
    pub(super) products: Vec<XboxProduct>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxProduct {
    pub(super) product_id: String,
    #[serde(default)]
    pub(super) product_type: String,
    #[serde(default)]
    pub(super) localized_properties: Vec<XboxLocalized>,
    #[serde(default)]
    market_properties: Vec<XboxMarket>,
    properties: Option<XboxProps>,
    #[serde(default)]
    display_sku_availabilities: Vec<XboxSkuAvailability>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxLocalized {
    #[serde(default)]
    pub(super) product_title: String,
    #[serde(default)]
    short_description: String,
    #[serde(default)]
    product_description: String,
    #[serde(default)]
    developer_name: String,
    #[serde(default)]
    publisher_name: String,
    publisher_website_uri: Option<String>,
    #[serde(default)]
    pub(super) images: Vec<XboxImage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
pub(super) struct XboxImage {
    #[serde(default)]
    image_purpose: String,
    #[serde(default)]
    uri: String,
    #[serde(default)]
    width: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxMarket {
    original_release_date: Option<String>,
    #[serde(default)]
    usage_data: Vec<XboxUsage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxUsage {
    #[serde(default)]
    aggregate_time_span: String,
    average_rating: Option<f32>,
    rating_count: Option<u64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxProps {
    #[serde(default)]
    categories: Option<Vec<String>>,
    category: Option<String>,
    #[serde(default)]
    attributes: Option<Vec<XboxAttribute>>,
    package_family_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxAttribute {
    #[serde(default)]
    name: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxSkuAvailability {
    sku: Option<XboxSku>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxSku {
    properties: Option<XboxSkuProps>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxSkuProps {
    #[serde(default)]
    packages: Option<Vec<XboxPackage>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxPackage {
    #[serde(default)]
    platform_dependencies: Option<Vec<XboxPlatform>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxPlatform {
    #[serde(default)]
    platform_name: String,
}

/// Catalog image URIs are protocol-relative and take a `w` resize parameter.
pub(super) fn xbox_image(images: &[XboxImage], purposes: &[&str], width: u32) -> Option<String> {
    purposes.iter().find_map(|purpose| {
        images
            .iter()
            .filter(|i| i.image_purpose == *purpose)
            .max_by_key(|i| i.width)
            .and_then(|i| xbox_url(&i.uri, width))
    })
}

fn xbox_url(uri: &str, width: u32) -> Option<String> {
    let url = match uri.strip_prefix("//") {
        Some(rest) => format!("https://{rest}"),
        None => uri.to_string(),
    };
    url.starts_with("https://").then(|| format!("{url}?w={width}"))
}

pub(super) const XBOX_COVER: &[&str] = &["Poster", "BrandedKeyArt", "BoxArt"];
const XBOX_HERO: &[&str] = &["SuperHeroArt", "TitledHeroArt"];

const XBOX_FEATURES: &[(&str, &str)] = &[
    ("SinglePlayer", "Single-player"),
    ("XblOnlineMultiPlayer", "Online multiplayer"),
    ("XblLocalMultiPlayer", "Local multiplayer"),
    ("XblOnlineCoop", "Online Co-op"),
    ("XblLocalCoop", "Shared/Split Screen Co-op"),
    ("XblCrossPlatformMultiPlayer", "Cross-Platform Multiplayer"),
];

/// The long description often opens with the title on its own line; the short one is preferred.
fn xbox_description(l: &XboxLocalized) -> String {
    let short = l.short_description.trim();
    if !short.is_empty() {
        return short.to_string();
    }
    let title = l.product_title.trim();
    let text = l
        .product_description
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && *line != title)
        .take(2)
        .collect::<Vec<_>>()
        .join(" ");
    match text.char_indices().nth(420) {
        Some((cut, _)) => format!("{}...", text[..cut].trim_end()),
        None => text,
    }
}

fn xbox_release_date(raw: Option<&str>) -> Option<String> {
    let date = chrono::DateTime::parse_from_rfc3339(raw?).ok()?;
    // The catalog uses far-past placeholders for titles with no real date.
    (date.timestamp() > 0).then(|| date.format("%b %-d, %Y").to_string())
}

fn xbox_platforms(p: &XboxProduct) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let names = p
        .display_sku_availabilities
        .iter()
        .filter_map(|a| a.sku.as_ref()?.properties.as_ref()?.packages.as_ref())
        .flatten()
        .filter_map(|pkg| pkg.platform_dependencies.as_ref())
        .flatten()
        .map(|d| d.platform_name.as_str());
    for name in names {
        let label = match name {
            "Windows.Desktop" | "Windows.Universal" => "Windows",
            "Windows.Xbox" => "Xbox",
            _ => continue,
        };
        if !out.iter().any(|o| o == label) {
            out.push(label.to_string());
        }
    }
    out
}

pub(super) fn xbox_details_from(p: XboxProduct) -> Option<GameDetails> {
    let l = p.localized_properties.first()?;
    let props = p.properties.as_ref();
    let market = p.market_properties.first();
    let rating = market.and_then(|m| m.usage_data.iter().find(|u| u.aggregate_time_span == "AllTime"));
    let genres = props
        .and_then(|pr| pr.categories.clone().or_else(|| pr.category.clone().map(|c| vec![c])))
        .unwrap_or_default();
    let features = props
        .and_then(|pr| pr.attributes.as_ref())
        .map(|attrs| {
            XBOX_FEATURES
                .iter()
                .filter(|(key, _)| attrs.iter().any(|a| a.name == *key))
                .map(|(_, label)| label.to_string())
                .collect()
        })
        .unwrap_or_default();
    let screenshots = l
        .images
        .iter()
        .filter(|i| i.image_purpose == "Screenshot")
        .filter_map(|i| {
            Some(GameScreenshot {
                thumb: xbox_url(&i.uri, 480)?,
                full: xbox_url(&i.uri, 1920)?,
            })
        })
        .take(16)
        .collect();
    let nonempty = |s: &str| (!s.trim().is_empty()).then(|| vec![s.trim().to_string()]).unwrap_or_default();
    Some(GameDetails {
        steam_app_id: None,
        cover: xbox_image(&l.images, XBOX_COVER, 600),
        hero: xbox_image(&l.images, XBOX_HERO, 1920),
        store_url: Some(format!("https://apps.microsoft.com/detail/{}", p.product_id)),
        rating: rating.and_then(|r| r.average_rating).filter(|r| *r > 0.0),
        rating_count: rating.and_then(|r| r.rating_count).filter(|c| *c > 0),
        package_family: props
            .and_then(|pr| pr.package_family_name.clone())
            .filter(|s| !s.trim().is_empty()),
        name: l.product_title.trim().to_string(),
        description: xbox_description(l),
        genres,
        features,
        developers: nonempty(&l.developer_name),
        publishers: nonempty(&l.publisher_name),
        release_date: xbox_release_date(market.and_then(|m| m.original_release_date.as_deref())),
        website: https_only(l.publisher_website_uri.clone()),
        header: xbox_image(&l.images, &["BoxArt"], 600),
        screenshots,
        platforms: xbox_platforms(&p),
        recommendations: None,
        metacritic: None,
        xbox_product_id: Some(p.product_id),
    })
}
