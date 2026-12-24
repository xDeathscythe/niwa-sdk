//! Addresses on the image CDN of Sanity, with the same numbers as `@sanity/image-url`.
use serde::Serialize;

use super::{
    config::Config,
    content::{Asset, Picture},
};

const SIZES: [f64; 7] = [400.0, 640.0, 828.0, 1200.0, 1600.0, 2000.0, 2600.0];

#[derive(Serialize)]
pub struct ImageSource {
    pub src: String,
    pub srcset: Option<String>,
    pub width: i64,
    pub height: i64,
}

/// JavaScript rounds halves up. `f64::round` would move negative halves the other way.
fn round(value: f64) -> f64 {
    (value + 0.5).floor()
}

/// The size of the picture after the crop of the editor.
fn cropped(picture: &Picture, asset: &Asset) -> (f64, f64) {
    let crop = &picture.crop;
    (round(asset.width * (1.0 - crop.left - crop.right)), round(asset.height * (1.0 - crop.top - crop.bottom)))
}

/// One picture of an exact size: the largest part with that shape, around the hotspot, inside the crop.
fn image_url(config: &Config, picture: &Picture, asset: &Asset, width: f64, height: f64) -> String {
    // Seed images are plain files without a resizing service.
    let Some((name, format)) = asset.id.strip_prefix("image-").and_then(|id| id.rsplit_once('-')) else {
        return asset.url.clone();
    };
    if asset.url.starts_with('/') {
        return asset.url.clone();
    }
    let crop = &picture.crop;
    let (left, top) = (round(crop.left * asset.width), round(crop.top * asset.height));
    let crop_width = round(asset.width - crop.right * asset.width - left);
    let crop_height = round(asset.height - crop.bottom * asset.height - top);
    let (x, y) = picture.hotspot.as_ref().map_or((0.5, 0.5), |spot| (spot.x, spot.y));
    let ratio = width / height;
    // Moves the part over the hotspot, then back inside the crop.
    let place = |center: f64, size: f64, start: f64, length: f64| {
        let wanted = round(round(center) - size / 2.0).max(0.0);
        if wanted < start {
            start
        } else if wanted + size > start + length {
            start + length - size
        } else {
            wanted
        }
    };
    let rect = if crop_width / crop_height > ratio {
        let part = round(crop_height * ratio);
        (place(x * asset.width, part, left, crop_width), top, part, crop_height)
    } else {
        let part = round(crop_width / ratio);
        (left, place(y * asset.height, part, top, crop_height), crop_width, part)
    };
    let whole = rect == (0.0, 0.0, asset.width, asset.height);
    let rect = if whole { String::new() } else { format!("rect={},{},{},{}&", rect.0, rect.1, rect.2, rect.3) };
    let project = config.project_id.as_deref().unwrap_or("demo");
    format!(
        "https://cdn.sanity.io/images/{project}/{}/{name}.{format}?{rect}w={width}&h={height}&fit=crop&auto=format",
        config.dataset
    )
}

/// Addresses of one image in several widths, cut the way the editor set it.
pub fn image_source(config: &Config, picture: &Picture, ratio: Option<f64>) -> Option<ImageSource> {
    let asset = picture.asset.as_ref()?;
    let (full_width, full_height) = cropped(picture, asset);
    let height = |width: f64| round(ratio.map_or_else(|| width * full_height / full_width, |ratio| width / ratio));
    let at = |width: f64| image_url(config, picture, asset, width, height(width));
    let largest = full_width.min(SIZES[SIZES.len() - 1]);
    let widths = SIZES.into_iter().filter(|size| *size < largest).chain([largest]);
    let width = full_width.min(1600.0);
    Some(ImageSource {
        src: at(width),
        srcset: (!asset.url.starts_with('/'))
            .then(|| widths.map(|size| format!("{} {size}w", at(size))).collect::<Vec<_>>().join(", ")),
        width: width as i64,
        height: height(width) as i64,
    })
}

#[derive(Serialize)]
pub struct ShareImage {
    pub url: String,
    pub width: i64,
    pub height: i64,
    pub alt: String,
}

/// 1200 by 630 around the hotspot, for link previews.
pub fn share_image(config: &Config, picture: Option<&Picture>) -> Option<ShareImage> {
    let picture = picture?;
    let asset = picture.asset.as_ref()?;
    let url = config.full(&image_url(config, picture, asset, 1200.0, 630.0));
    Some(ShareImage { url, width: 1200, height: 630, alt: picture.alt.clone() })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{super::config::test_config, *};

    #[test]
    fn a_picture_is_cut_around_the_hotspot_and_inside_the_crop() {
        let picture: Picture = serde_json::from_value(json!({
            "crop": { "top": 0.1, "bottom": 0.05, "left": 0.2, "right": 0 },
            "hotspot": { "x": 0.7, "y": 0.4, "width": 0.3, "height": 0.3 },
            "asset": { "_id": "image-abc-1600x1200-png", "url": "https://cdn.sanity.io/x.png", "width": 1600, "height": 1200 }
        }))
        .unwrap();
        let source = image_source(&test_config(&[]), &picture, Some(21.0 / 9.0)).unwrap();
        assert_eq!((source.width, source.height), (1280, 549));
        assert_eq!(
            source.src,
            "https://cdn.sanity.io/images/testproj/production/abc-1600x1200.png?rect=320,206,1280,549&w=1280&h=549&fit=crop&auto=format"
        );
        assert!(source.srcset.unwrap().starts_with(
            "https://cdn.sanity.io/images/testproj/production/abc-1600x1200.png?rect=320,207,1280,547&w=400&h=171"
        ));
    }

    #[test]
    fn a_file_of_the_example_content_stays_as_it_is() {
        let picture: Picture = serde_json::from_value(json!({
            "asset": { "_id": "image-pond", "url": "/seed/pond.png", "width": 1600, "height": 1200 }
        }))
        .unwrap();
        let source = image_source(&test_config(&[]), &picture, None).unwrap();
        assert_eq!((source.src.as_str(), source.srcset), ("/seed/pond.png", None));
    }
}
