/**
 * The Linux part of the release contract in updater.json, shared by check-public-build and
 * verify-website-release. Entries are optional: a release without Linux files is valid.
 *   platforms.linux-x86_64-appimage / linux-x86_64-deb  { url, signature }  (tauri updater)
 *   linux.appImage / linux.deb                          { sha256 }           (site and verify only)
 */
const REPO_DOWNLOAD = 'https://github.com/UnboundAngel/RuForge/releases/download';

const KINDS = [
  { key: 'appImage', platform: 'linux-x86_64-appimage', ext: 'AppImage' },
  { key: 'deb', platform: 'linux-x86_64-deb', ext: 'deb' },
];

/** Linux assets this release publishes, with the URL the contract requires. */
export function linuxAssets(updater) {
  const version = updater.version;
  return KINDS.filter((k) => updater.platforms?.[k.platform]).map((k) => ({
    ...k,
    name: `RuForge_${version}_amd64.${k.ext}`,
    url: updater.platforms[k.platform].url,
    expectedUrl: `${REPO_DOWNLOAD}/v${version}/RuForge_${version}_amd64.${k.ext}`,
    sha256: updater.linux?.[k.key]?.sha256 ?? null,
  }));
}

/** Contract violations as plain sentences; empty when fine or when no Linux files are listed. */
export function linuxContractProblems(updater) {
  const problems = [];
  const assets = linuxAssets(updater);
  for (const a of assets) {
    if (a.url !== a.expectedUrl) problems.push(`${a.platform} url is ${a.url}, expected ${a.expectedUrl}`);
    if (a.sha256 !== null && !/^[0-9a-f]{64}$/.test(a.sha256)) problems.push(`linux.${a.key}.sha256 is not 64 lowercase hex characters`);
  }
  for (const k of KINDS) {
    if (updater.linux?.[k.key] && !assets.some((a) => a.key === k.key)) {
      problems.push(`linux.${k.key} has a checksum but platforms.${k.platform} is missing`);
    }
  }
  return problems;
}

/**
 * Linux updater keys the live updater.json has and the next one drops. Once a Linux build has
 * shipped, a release without Linux files strands those users: the updater cannot find their
 * platform, so they never hear about later releases either.
 */
export function droppedLinuxPlatforms(previous, next) {
  const linuxKeys = (u) => Object.keys(u?.platforms ?? {}).filter((k) => k.startsWith('linux-x86_64'));
  const kept = new Set(linuxKeys(next));
  return linuxKeys(previous).filter((k) => !kept.has(k));
}
