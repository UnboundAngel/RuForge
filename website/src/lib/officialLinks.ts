import { SITE } from './site';
import { SOURCE } from './siteCopy';

export interface OfficialLink {
  name: string;
  href: string;
  /** What people see and should compare against, like a domain or package ID. */
  shown: string;
  note: string;
}

export const OFFICIAL_LINKS: OfficialLink[] = [
  {
    name: 'Website',
    href: SITE.url,
    shown: 'ruforge.app',
    note: "The site you're on. The download page here gives you the installer",
  },
  {
    name: 'GitHub',
    href: SITE.github,
    shown: 'github.com/UnboundAngel/RuForge',
    note: SOURCE.short,
  },
  {
    name: 'Microsoft Store',
    href: 'https://apps.microsoft.com/detail/9MZDVLLHZ6H0',
    shown: 'apps.microsoft.com/detail/9MZDVLLHZ6H0',
    note: 'The only Store listing. Same app, and the Store keeps it updated for you',
  },
  {
    name: 'WinGet',
    href: 'https://github.com/microsoft/winget-pkgs/tree/master/manifests/u/UnboundAngel/RuForge',
    shown: 'winget install UnboundAngel.RuForge',
    note: 'The only package ID. It installs the same file as the download page',
  },
  {
    name: 'AlternativeTo',
    href: 'https://alternativeto.net/software/ruforge/about/',
    shown: 'alternativeto.net/software/ruforge',
    note: 'The listing, plus a list of other free downloaders I put together',
  },
  {
    name: 'X',
    href: 'https://x.com/RuForgeApp',
    shown: 'x.com/RuForgeApp',
    note: 'Updates and the occasional sneak peek',
  },
];

export const OFFICIAL_INTRO =
  "These are the only places RuForge lives. If you found it anywhere else (another website, a mirror, a package with a different name), it isn't from me, so don't install it.";

export const OFFICIAL_FACTS = [
  'RuForge is free. Nobody should ask you to pay for it or for a "pro" version',
  'The app updates itself from ruforge.app and GitHub (or through the Store if you got it there), so you never need an update from somewhere else',
  "It's not on Chocolatey or Scoop yet. A listing there right now isn't mine",
];
