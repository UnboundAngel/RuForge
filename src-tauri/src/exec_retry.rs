//! Running a binary RuForge just wrote. Another thread's fork can still hold the write fd for a
//! moment after the file is closed, and exec of a file open for writing fails with ETXTBSY until
//! that child execs or exits.

use std::future::Future;
use std::time::Duration;

const BACKOFF_MS: [u64; 5] = [50, 100, 200, 400, 800];

/// Runs `attempt` again after a short wait while it fails with ETXTBSY; any other result returns.
pub(crate) async fn retry_text_file_busy<T, F, Fut>(mut attempt: F) -> std::io::Result<T>
where
    F: FnMut() -> Fut,
    Fut: Future<Output = std::io::Result<T>>,
{
    for delay in BACKOFF_MS {
        match attempt().await {
            Err(e) if is_text_file_busy(&e) => tokio::time::sleep(Duration::from_millis(delay)).await,
            other => return other,
        }
    }
    attempt().await
}

/// "Text file busy" (ETXTBSY, os error 26): the binary is still open for writing somewhere.
#[cfg(target_os = "linux")]
fn is_text_file_busy(e: &std::io::Error) -> bool {
    e.raw_os_error() == Some(26)
}

#[cfg(not(target_os = "linux"))]
fn is_text_file_busy(_: &std::io::Error) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[cfg(target_os = "linux")]
    #[test]
    fn only_etxtbsy_is_retried() {
        assert!(is_text_file_busy(&std::io::Error::from_raw_os_error(26)));
        assert!(!is_text_file_busy(&std::io::Error::from_raw_os_error(2)));
        assert!(!is_text_file_busy(&std::io::Error::other("busy")));
    }

    #[cfg(target_os = "linux")]
    #[tokio::test]
    async fn busy_is_retried_until_it_starts() {
        let calls = Cell::new(0);
        let started = retry_text_file_busy(|| {
            calls.set(calls.get() + 1);
            let n = calls.get();
            async move { if n < 3 { Err(std::io::Error::from_raw_os_error(26)) } else { Ok(n) } }
        })
        .await;
        assert_eq!(started.unwrap(), 3);
    }

    #[tokio::test]
    async fn other_errors_return_at_once() {
        let calls = Cell::new(0);
        let out: std::io::Result<()> = retry_text_file_busy(|| {
            calls.set(calls.get() + 1);
            async { Err(std::io::Error::from_raw_os_error(2)) }
        })
        .await;
        assert!(out.is_err());
        assert_eq!(calls.get(), 1);
    }
}
