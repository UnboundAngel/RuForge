//! Panel and overlay rectangles the app sends for the glance page, clamped before use.

/// More than this many app overlays over the page at once is not a real state.
const MAX_HOLES: usize = 16;

/// Far past any real screen, and small enough that pixel math on it cannot overflow an `i32`.
const MAX_COORD: f64 = 100_000.0;

/// A rounded rectangle in main-window logical pixels.
#[derive(Clone, Copy, serde::Deserialize)]
pub struct GlanceRect {
    pub(super) x: f64,
    pub(super) y: f64,
    pub(super) width: f64,
    pub(super) height: f64,
    pub(super) radius: f64,
}

impl GlanceRect {
    /// Clamped into range; `None` when any value is NaN or infinite.
    pub(super) fn checked(self) -> Option<Self> {
        let v = [self.x, self.y, self.width, self.height, self.radius];
        if !v.iter().all(|n| n.is_finite()) {
            return None;
        }
        let pos = |n: f64| n.clamp(-MAX_COORD, MAX_COORD);
        let len = |n: f64| n.clamp(0.0, MAX_COORD);
        Some(Self { x: pos(self.x), y: pos(self.y), width: len(self.width), height: len(self.height), radius: len(self.radius) })
    }
}

/// The overlay list, read without ever holding more than `MAX_HOLES` of it in memory.
pub struct GlanceHoles(pub(super) Vec<GlanceRect>);

impl<'de> serde::Deserialize<'de> for GlanceHoles {
    fn deserialize<D: serde::Deserializer<'de>>(de: D) -> Result<Self, D::Error> {
        struct Visit;
        impl<'de> serde::de::Visitor<'de> for Visit {
            type Value = GlanceHoles;
            fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
                f.write_str("a list of rectangles")
            }
            fn visit_seq<A: serde::de::SeqAccess<'de>>(self, mut seq: A) -> Result<GlanceHoles, A::Error> {
                let mut out = Vec::with_capacity(MAX_HOLES);
                while out.len() < MAX_HOLES {
                    match seq.next_element::<GlanceRect>()? {
                        Some(r) => out.push(r),
                        None => return Ok(GlanceHoles(out)),
                    }
                }
                while seq.next_element::<serde::de::IgnoredAny>()?.is_some() {}
                Ok(GlanceHoles(out))
            }
        }
        de.deserialize_seq(Visit)
    }
}
