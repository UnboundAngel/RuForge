use super::LoudnessProfile;

/// Seconds per curve point. Short-term loudness already spans 3s, so finer steps add size, not detail.
pub const STEP_SEC: f32 = 0.5;
const FLOOR_LUFS: f32 = -70.0;

fn tenths(v: f32) -> i16 {
    (v.max(FLOOR_LUFS).min(20.0) * 10.0).round() as i16
}

fn value_after_colon(line: &str) -> Option<f32> {
    line.split_once(':')?.1.split_whitespace().next()?.parse().ok()
}

/// Reads the ebur128 summary ffmpeg prints to stderr at the end of a run.
fn parse_summary(stderr: &str) -> Option<(f32, f32, f32)> {
    let mut integrated = None;
    let mut lra = None;
    let mut peak = None;
    for line in stderr.lines().map(str::trim) {
        if line.starts_with("I:") {
            integrated = value_after_colon(line);
        } else if line.starts_with("LRA:") {
            lra = value_after_colon(line);
        } else if line.starts_with("Peak:") {
            peak = value_after_colon(line);
        }
    }
    Some((integrated?, lra.unwrap_or(0.0), peak.unwrap_or(0.0)))
}

/// `stdout` is ametadata print output: a `frame:N pts:.. pts_time:T` line followed by
/// `lavfi.r128.<key>=<value>` lines for that 100ms frame.
pub fn parse(stdout: &str, stderr: &str) -> Option<LoudnessProfile> {
    let (integrated, lra, true_peak) = parse_summary(stderr)?;
    let mut short_term: Vec<i16> = Vec::new();
    let mut momentary_max: Vec<i16> = Vec::new();
    let mut bucket = 0usize;
    for line in stdout.lines() {
        if let Some(rest) = line.split("pts_time:").nth(1) {
            let t: f32 = rest.trim().parse().unwrap_or(0.0);
            bucket = (t.max(0.0) / STEP_SEC) as usize;
            continue;
        }
        let Some((key, raw)) = line.trim().split_once('=') else { continue };
        let Ok(v) = raw.parse::<f32>() else { continue };
        let slot = match key {
            "lavfi.r128.S" => &mut short_term,
            "lavfi.r128.M" => &mut momentary_max,
            _ => continue,
        };
        if slot.len() <= bucket {
            let fill = slot.last().copied().unwrap_or_else(|| tenths(FLOOR_LUFS));
            slot.resize(bucket + 1, fill);
            slot[bucket] = tenths(v);
        } else if key == "lavfi.r128.M" {
            slot[bucket] = slot[bucket].max(tenths(v));
        } else {
            slot[bucket] = tenths(v);
        }
    }
    if !integrated.is_finite() || integrated < FLOOR_LUFS {
        return None;
    }
    Some(LoudnessProfile {
        v: super::PROFILE_VERSION,
        integrated,
        lra,
        true_peak,
        step: STEP_SEC,
        short_term,
        momentary_max,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const STDERR: &str = "  Integrated loudness:\n    I:          -8.8 LUFS\n    Threshold: -21.0 LUFS\n\n  Loudness range:\n    LRA:        19.2 LU\n\n  True peak:\n    Peak:        3.8 dBFS\n";

    #[test]
    fn buckets_frames_into_half_seconds() {
        let mut out = String::new();
        for i in 0..10 {
            out.push_str(&format!("frame:{i} pts:{} pts_time:{}\n", i * 4800, i as f32 / 10.0));
            out.push_str(&format!("lavfi.r128.M=-{}.0\nlavfi.r128.S=-{}.5\n", 20 - i, 30 - i));
        }
        let p = parse(&out, STDERR).expect("profile");
        assert_eq!(p.integrated, -8.8);
        assert_eq!(p.lra, 19.2);
        assert_eq!(p.true_peak, 3.8);
        assert_eq!(p.short_term, vec![-265, -215]);
        assert_eq!(p.momentary_max, vec![-160, -110]);
    }

    #[test]
    fn silence_is_floored_and_missing_summary_fails() {
        let out = "frame:0 pts:0 pts_time:0\nlavfi.r128.S=-120.691\n";
        let p = parse(out, STDERR).expect("profile");
        assert_eq!(p.short_term, vec![-700]);
        assert!(parse(out, "no summary").is_none());
    }
}
