//! App playback and YouTube take turns: whichever starts last pauses the other.

/// Records whether `label` can be heard and returns the surfaces it must pause, which is only
/// ever non-empty on the report where it starts.
///
/// A paused surface stays listed until its own report says so. Dropping it here would make a
/// report already on its way look like a fresh start and pause the one that just took over.
/// Main and the minis are left alone among themselves: they hand playback over on their own.
pub(super) fn start_turn(
    audible: &mut Vec<String>,
    label: &str,
    is_audible: bool,
    is_youtube: impl Fn(&str) -> bool,
) -> Vec<String> {
    let was_audible = audible.iter().any(|l| l == label);
    if !is_audible {
        audible.retain(|l| l != label);
        return Vec::new();
    }
    if was_audible {
        return Vec::new();
    }
    let to_pause = audible
        .iter()
        .filter(|l| is_youtube(l) || is_youtube(label))
        .cloned()
        .collect();
    audible.push(label.to_string());
    to_pause
}

#[cfg(test)]
mod tests {
    use super::*;

    fn turn(audible: &mut Vec<String>, label: &str, on: bool) -> Vec<String> {
        start_turn(audible, label, on, |l| l.contains("explore"))
    }

    #[test]
    fn last_started_wins_in_both_directions() {
        let mut a = Vec::new();
        assert!(turn(&mut a, "explorer-view", true).is_empty());
        assert_eq!(turn(&mut a, "main", true), ["explorer-view"]);
        turn(&mut a, "explorer-view", false);
        assert_eq!(turn(&mut a, "explorer-view", true), ["main"]);
    }

    #[test]
    fn late_report_from_the_paused_side_does_not_bounce() {
        let mut a = Vec::new();
        turn(&mut a, "explorer-view", true);
        turn(&mut a, "main", true);
        assert!(turn(&mut a, "explorer-view", true).is_empty());
        assert!(turn(&mut a, "main", true).is_empty());
    }

    #[test]
    fn app_players_do_not_pause_each_other() {
        let mut a = Vec::new();
        turn(&mut a, "main", true);
        assert!(turn(&mut a, "music-mini", true).is_empty());
    }

    #[test]
    fn silent_surfaces_are_not_paused() {
        let mut a = Vec::new();
        turn(&mut a, "explorer-view", true);
        turn(&mut a, "explorer-view", false);
        assert!(turn(&mut a, "main", true).is_empty());
    }
}
