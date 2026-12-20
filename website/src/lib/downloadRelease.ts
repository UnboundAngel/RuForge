import { LINUX_RELEASE, WINDOWS_SHA256 } from './appVersion';
import { SITE } from './site';

export function releaseTag(version: string): string {
  return version.startsWith('v') ? version : `v${version}`;
}

export function windowsInstallerFilename(version: string = SITE.latestVersion): string {
  return `RuForge_${version}_x64-setup.exe`;
}

/** GitHub Releases asset (may block cross-origin fetch in the browser). */
export function windowsInstallerDownloadUrl(version: string = SITE.latestVersion): string {
  const tag = releaseTag(version);
  return `${SITE.releases}/download/${tag}/${windowsInstallerFilename(version)}`;
}

/** Same-origin copy for site-hosted download (put file in website/public/releases/). */
export function siteHostedInstallerUrl(version: string = SITE.latestVersion): string {
  return `/releases/${windowsInstallerFilename(version)}`;
}

/** Same-origin mirror first (when deployed), then GitHub (often CORS-blocked in browser). */
export function installerFetchUrls(version: string = SITE.latestVersion): string[] {
  return [siteHostedInstallerUrl(version), windowsInstallerDownloadUrl(version)];
}

/** Browser navigation fallback when `fetch` cannot stream (GitHub CORS). */
export function directInstallerDownloadUrl(version: string = SITE.latestVersion): string {
  return windowsInstallerDownloadUrl(version);
}

export type LinuxDownloads = {
  appImage: { url: string; filename: string } | null;
  deb: { url: string; filename: string } | null;
};

function linuxAsset(version: string, ext: 'AppImage' | 'deb', published: boolean) {
  if (!published) return null;
  const filename = `RuForge_${version}_amd64.${ext}`;
  return { url: `${SITE.releases}/download/${releaseTag(version)}/${filename}`, filename };
}

/** A Linux file is offered only when updater.json lists it for this release; null means "coming soon". */
export function linuxDownloads(version: string = SITE.latestVersion): LinuxDownloads {
  return {
    appImage: linuxAsset(version, 'AppImage', LINUX_RELEASE.appImage),
    deb: linuxAsset(version, 'deb', LINUX_RELEASE.deb),
  };
}

/** VirusTotal report for the current Windows installer, keyed by the sha256 the release records in updater.json. */
export function virusTotalReportUrl(): string | null {
  return /^[0-9a-f]{64}$/.test(WINDOWS_SHA256) ? `https://www.virustotal.com/gui/file/${WINDOWS_SHA256}` : null;
}

export function releaseNotesUrl(version: string = SITE.latestVersion): string {
  return `${SITE.releases}/tag/${releaseTag(version)}`;
}

/** Reject SPA/HTML fallthrough and truncated responses (see website/public/releases/README.md). */
export const MIN_INSTALLER_BYTES = 80 * 1024 * 1024;
