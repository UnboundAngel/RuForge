import type { DocsSection } from './docsTree';

/** Settings through Contributing, the tail of the sidebar tree. */
export const DOCS_TREE_LATER: DocsSection[] = [
  {
    id: 'settings',
    label: 'Settings',
    pages: [
      {
        slug: 'general',
        title: 'General settings',
        description:
          'Theme, accent color, paths, and startup behavior.',
        outline: [
          'Theme and accent',
          'Startup behavior',
          'Paths',
          'Debugging toggle',
        ],
      },
      {
        slug: 'downloads-settings',
        title: 'Downloads settings',
        description:
          'Output folder, parallel jobs, cookie sync, and automatic scrubber previews.',
        outline: [
          'Output folder',
          'Parallel jobs',
          'Auto scrubber previews',
          'yt-dlp update',
        ],
      },
      {
        slug: 'playback-settings',
        title: 'Playback settings',
        description:
          'Auto-advance, prefetch, SponsorBlock categories, and ReplayGain.',
        outline: [
          'Auto-advance',
          'Prefetch',
          'SponsorBlock tree',
          'ReplayGain',
        ],
      },
      {
        slug: 'advanced-and-debugging',
        title: 'Advanced and debugging',
        description:
          'App update check, yt-dlp version, regroup tool, and cycle updater.',
        outline: [
          'Check for updates',
          'yt-dlp check and update',
          'Regroup playlists',
          'Cycle updater',
        ],
      },
    ],
  },
  {
    id: 'explorer',
    label: 'Explorer',
    pages: [
      {
        slug: 'when-to-use-explorer',
        title: 'When to use Explorer',
        description:
          'Cookie and session flows for age-restricted or members-only content.',
        outline: [
          'Use cases',
          'Not a general browser',
          'Title bar navigation',
        ],
      },
      {
        slug: 'cookie-export',
        title: 'Cookie export',
        description:
          'How Explorer passes cookies to yt-dlp for authenticated downloads.',
        outline: [
          'Browser context',
          'Export flow',
          'Fallback without cookies',
        ],
      },
    ],
  },
  {
    id: 'auto-updater',
    label: 'Auto-updater',
    pages: [
      {
        slug: 'how-updates-work',
        title: 'How updates work',
        description:
          'Signed Windows updates checked on startup with a teaser card and post-install notes.',
        outline: [
          'Check on startup',
          'Download and install',
          'Signature verification',
        ],
      },
      {
        slug: 'whats-new-screen',
        title: "What's new screen",
        description:
          'Post-install modal with additions, fixes, and the version teaser.',
        outline: [
          'Teaser card',
          'Structured notes',
          'Version comparison',
        ],
      },
    ],
  },
  {
    id: 'troubleshooting',
    label: 'Troubleshooting',
    pages: [
      {
        slug: 'common-issues',
        title: 'Common issues',
        description:
          'Fix downloads that stall or fail, videos that need a sign-in, and files missing from your library.',
        outline: [
          'A download stalls or times out',
          'A download fails',
          'The video needs you to sign in',
          'Not enough storage',
          'A file is missing from your library',
          'The app shows an error screen',
        ],
      },
      {
        slug: 'report-a-bug',
        title: 'Report a bug',
        description:
          'What to include in a GitHub issue so the problem can be found and fixed.',
        outline: [
          'Before you report',
          'What to include',
          'From the error screen',
          'Where to post it',
        ],
      },
      {
        slug: 'known-limitations',
        title: 'Known limitations',
        description:
          'What RuForge does not do yet, so you know before you hit it.',
        outline: [
          'Windows only',
          'Made for YouTube',
          'Signed-in videos need cookies',
          'Audio playback',
        ],
      },
      {
        slug: 'faq',
        title: 'FAQ',
        description:
          'Quick answers about cost, accounts, downloads, updates, and your data.',
        outline: [
          'Is RuForge free?',
          'Do I need a YouTube account?',
          'Where do my downloads go?',
          'Can I download whole playlists?',
          'Does it work offline?',
          'How do updates work?',
          'Is there a Mac or Linux version?',
          'Does RuForge collect my data?',
        ],
      },
    ],
  },
  {
    id: 'about',
    label: 'About RuForge',
    pages: [
      {
        slug: 'about',
        title: 'About RuForge',
        description:
          'What RuForge is, what it is built on, and why it runs on Windows.',
        outline: [
          'What RuForge does',
          'What it is built on',
          'Why Windows first',
          'Free and open source',
        ],
      },
      {
        slug: 'open-source',
        title: 'Open source',
        description:
          'The license, the source code, and the open projects RuForge stands on.',
        outline: [
          'License',
          'Source code',
          'Open projects inside RuForge',
          'Get involved',
        ],
      },
      {
        slug: 'security-and-privacy',
        title: 'Security and privacy',
        description:
          'What stays on your PC, what goes out and why, and how updates are kept safe.',
        outline: [
          'No account, no ads',
          'What leaves your PC',
          'Your YouTube sign-in',
          'Usage stats and crash reports',
          'Signed updates',
          'Where your data lives',
        ],
      },
      {
        slug: 'contact',
        title: 'Contact and community',
        description:
          'Where to ask questions, share ideas, report bugs, and report security issues.',
        outline: [
          'Questions and ideas',
          'Bugs',
          'Security issues',
        ],
      },
    ],
  },
  {
    id: 'contributing',
    label: 'Contributing',
    pages: [
      {
        slug: 'build-from-source',
        title: 'Build from source',
        description:
          'Clone, install dependencies, run Tauri dev, and signed Windows build notes.',
        outline: [
          'Prerequisites',
          'Dev command',
          'Signed build',
          'Binaries',
        ],
      },
      {
        slug: 'contributing-guide',
        title: 'Contributing guide',
        description:
          'Code style, Shipped log, and release expectations for contributors.',
        outline: [
          'Pull requests',
          'Repo conventions',
          'No emdashes rule',
          'Release ritual',
        ],
      },
    ],
  },
];
