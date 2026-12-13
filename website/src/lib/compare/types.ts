/** Shapes of the RuForge vs competitor pages and the cells their rows are built from. */

import type { ImageMetadata } from 'astro';

export type CompareMark = 'yes' | 'no' | 'some';

export interface CompareCell {
  mark: CompareMark;
  note: string;
}

export interface CompareRow {
  feature: string;
  ruforge: CompareCell;
  them: CompareCell;
}

export interface CompareSource {
  label: string;
  href: string;
}

export interface ComparePageDef {
  slug: string;
  name: string;
  /** Fits the app labels in the narrow both-have rows. */
  shortName?: string;
  /** The app's official icon, from its own repo or site. */
  logo: ImageMetadata;
  /** Main color of the app's logo; the Download button morphs to it on the site circle. */
  brandColor: string;
  /** Text color that passes contrast on brandColor. */
  brandInk: string;
  /** Price and license line for the mobile index row. */
  priceLine: string;
  /** Price fact on the index card. */
  price: string;
  /** One short sentence for the index card. */
  blurb: string;
  metaTitle: string;
  metaDescription: string;
  description: string;
  /** ISO date the competitor facts were last checked. */
  checked: string;
  pickRuforge: string[];
  pickThem: string[];
  rows: CompareRow[];
  sources: CompareSource[];
}

export const yes = (note = ''): CompareCell => ({ mark: 'yes', note });
export const no = (note = ''): CompareCell => ({ mark: 'no', note });
export const some = (note: string): CompareCell => ({ mark: 'some', note });
