//! Directory reads shared by the filesystem walks. A walk is capped by entries visited, not just by
//! results, so a huge tree or a loop through a bind mount cannot stall it, and it never steps
//! through a symlink or junction.

use std::fs::DirEntry;
use std::path::Path;

pub struct VisitBudget {
    left: usize,
}

impl VisitBudget {
    pub fn new(max_visited: usize) -> Self {
        Self { left: max_visited }
    }

    pub fn exhausted(&self) -> bool {
        self.left == 0
    }

    /// Entries of `dir` sorted by case-folded name, charged against the budget. Links are dropped
    /// here: `DirEntry::file_type` does not follow them, so a link loop or a link onto another tree
    /// is never entered, and callers may trust its `is_dir` / `is_file`.
    pub fn sorted_entries(&mut self, dir: &Path) -> std::io::Result<Vec<DirEntry>> {
        let mut entries: Vec<DirEntry> = std::fs::read_dir(dir)?.flatten().take(self.left).collect();
        self.left -= entries.len();
        entries.retain(|e| e.file_type().is_ok_and(|t| !t.is_symlink()));
        entries.sort_by_cached_key(|e| e.file_name().to_string_lossy().to_lowercase());
        Ok(entries)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(unix)]
    fn links_are_skipped_and_the_budget_counts_every_entry() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join("b")).unwrap();
        std::fs::write(dir.path().join("A.mp3"), b"x").unwrap();
        std::os::unix::fs::symlink(dir.path(), dir.path().join("loop")).unwrap();
        let mut budget = VisitBudget::new(10);
        let names: Vec<String> = budget
            .sorted_entries(dir.path())
            .unwrap()
            .iter()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, ["A.mp3", "b"]);
        let mut small = VisitBudget::new(2);
        assert!(small.sorted_entries(dir.path()).unwrap().len() <= 2);
        assert!(small.exhausted());
        assert!(small.sorted_entries(dir.path()).unwrap().is_empty());
    }
}
