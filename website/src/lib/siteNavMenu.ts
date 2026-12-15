import type { NavSectionId } from './sitePages';

export type NavFeaturedVariant = 'portrait' | 'landscape' | 'hero';

export interface NavFeaturedItem {
  slug: string;
  title: string;
  subtitle?: string;
  badge?: string;
  /** Overrides the section page link. */
  href?: string;
  image: string;
  variant: NavFeaturedVariant;
  /** Animated shadow overlay color for featured cards. */
  shadowColor?: string;
}

/** Window widths (panel width plus 3rem) below which a mega panel stacks. */
export type NavStackBreakpoint = '34rem' | '41rem' | '43rem' | '45rem' | '57rem';

export interface NavMenuConfig {
  /** Slugs omitted from the text link columns (shown as featured cards instead). */
  featuredSlugs: string[];
  featured: NavFeaturedItem[];
  layout: 'links-featured-row' | 'links-featured-pair' | 'links-featured-single' | 'links-icons' | 'featured-grid';
  /** Locks mega-menu size so Radix viewport does not animate/collapse. */
  panelClass: string;
  /** Below this window width the panel stacks, takes the window width and drops card images. */
  stackBelow: NavStackBreakpoint;
}

export const NAV_MENU_CONFIG: Record<NavSectionId, NavMenuConfig> = {
  features: {
    featuredSlugs: ['downloader', 'playlist-downloader', 'media-library', 'player', 'music', 'mini-player', 'games'],
    layout: 'featured-grid',
    panelClass: 'w-[54rem] min-h-[15.5rem]',
    stackBelow: '57rem',
    featured: [
      {
        slug: 'downloader',
        title: 'Downloader',
        image: '/tutorials/download2.webp',
        variant: 'hero',
        shadowColor: 'rgba(130, 130, 130, 1)',
      },
      {
        slug: 'playlist-downloader',
        title: 'Playlists and channels',
        image: '/tutorials/nav-playlists.webp',
        variant: 'hero',
        shadowColor: 'rgba(120, 120, 120, 1)',
      },
      {
        slug: 'media-library',
        title: 'Library',
        image: '/tutorials/library.webp',
        variant: 'hero',
        shadowColor: 'rgba(115, 115, 115, 1)',
      },
      {
        slug: 'player',
        title: 'Video Player',
        image: '/tutorials/nav-player.webp',
        variant: 'hero',
        shadowColor: 'rgba(100, 100, 100, 1)',
      },
      {
        slug: 'music',
        title: 'Music',
        image: '/tutorials/music-mode.webp',
        variant: 'hero',
        shadowColor: 'rgba(125, 125, 125, 1)',
      },
      {
        slug: 'mini-player',
        title: 'Mini Player',
        image: '/tutorials/nav-mini.webp',
        variant: 'hero',
        shadowColor: 'rgba(110, 110, 110, 1)',
      },
      {
        slug: 'games',
        title: 'Games',
        image: '/tutorials/nav-games.webp',
        variant: 'hero',
        shadowColor: 'rgba(115, 115, 115, 1)',
      },
      {
        slug: 'all',
        title: 'All features',
        subtitle: 'Everything RuForge does, on one page.',
        href: '/features/',
        image: '',
        variant: 'hero',
        shadowColor: 'rgba(130, 130, 130, 1)',
      },
    ],
  },
  company: {
    featuredSlugs: ['about', 'open-source'],
    layout: 'links-featured-pair',
    panelClass: 'w-[31rem] min-h-[14rem]',
    stackBelow: '34rem',
    featured: [
      {
        slug: 'about',
        title: 'About RuForge',
        subtitle: 'Local-first on Windows',
        image: '',
        variant: 'landscape',
        shadowColor: 'rgba(145, 145, 145, 1)',
      },
      {
        slug: 'open-source',
        title: 'Open source',
        subtitle: 'Apache-2.0 on GitHub',
        image: '',
        variant: 'landscape',
        shadowColor: 'rgba(100, 100, 100, 1)',
      },
    ],
  },
  resources: {
    featuredSlugs: ['install'],
    layout: 'links-featured-single',
    panelClass: 'w-[31rem] min-h-[14.5rem]',
    stackBelow: '34rem',
    featured: [
      {
        slug: 'install',
        title: 'Getting started',
        subtitle: 'Install and first download',
        badge: 'Start here',
        image: '/tutorials/resources.webp',
        variant: 'hero',
        shadowColor: 'rgba(135, 135, 135, 1)',
      },
    ],
  },
  help: {
    featuredSlugs: [],
    layout: 'links-featured-single',
    panelClass: 'w-[31rem] min-h-[14.5rem]',
    stackBelow: '34rem',
    featured: [
      {
        slug: 'library-folders',
        href: '/docs/library-folders/',
        title: 'Your library',
        subtitle: 'Where files save, adding folders',
        image: '/tutorials/playlists.webp',
        variant: 'hero',
        shadowColor: 'rgba(125, 125, 125, 1)',
      },
    ],
  },
  docs: {
    featuredSlugs: [],
    layout: 'links-icons',
    panelClass: 'w-[42rem] min-h-[16rem]',
    stackBelow: '45rem',
    featured: [],
  },
};