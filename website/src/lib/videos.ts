import data from '../content/videos.json';
import { releaseAnchor } from './releaseNotes';
import { SITE } from './site';

export interface VideoMedia {
  src: string;
  poster: string;
  width: number;
  height: number;
}

/** One clip per release; a new release adds a row to `videos.json`. */
export interface UpdateVideo {
  version: string;
  date: string;
  title: string;
  /** On-page copy in Angel's voice. */
  caption: string;
  /** Plain sentence for JSON-LD. */
  description: string;
  seconds: number;
  /** 2:1, the home page film; without it the home page shows `tall`. */
  wide?: VideoMedia;
  /** 4:5, the videos page. */
  tall: VideoMedia;
  /** 9:16, the /m/ pages. */
  story: VideoMedia;
  links: { label: string; href: string }[];
}

export const VIDEOS: UpdateVideo[] = [...data].sort((a, b) => b.date.localeCompare(a.date));

export const FOLLOW_LINKS = [
  { label: 'X', href: 'https://x.com/RuForgeApp' },
  { label: 'Bluesky', href: 'https://bsky.app/profile/ruforgeapp.bsky.social' },
] as const;

export const videosHref = (mobile: boolean) => (mobile ? '/m/videos/' : '/videos/');

export const videoChangelogHref = (video: UpdateVideo, mobile: boolean) =>
  `${mobile ? '/m' : ''}/changelog/#${releaseAnchor(video.version)}`;

export const formatVideoDate = (date: string) =>
  new Date(date)
    .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
    .toLowerCase();

export function videoObjectSchema(video: UpdateVideo) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: video.description,
    thumbnailUrl: [`${SITE.url}${video.tall.poster}`, `${SITE.url}${video.story.poster}`],
    uploadDate: video.date,
    duration: `PT${video.seconds}S`,
    contentUrl: `${SITE.url}${video.tall.src}`,
    width: video.tall.width,
    height: video.tall.height,
    publisher: {
      '@type': 'Organization',
      '@id': `${SITE.url}/#organization`,
      name: 'Unbound Angel',
      url: SITE.url,
    },
  };
}
