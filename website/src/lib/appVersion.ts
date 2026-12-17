declare const __APP_VERSION__: string;
declare const __LINUX_RELEASE__: {
  appImage: boolean;
  deb: boolean;
  sha256: { appImage?: string; deb?: string };
};

export const APP_VERSION = __APP_VERSION__;
export const LINUX_RELEASE = __LINUX_RELEASE__;
