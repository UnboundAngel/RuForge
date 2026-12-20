/** Non-release builds wear an edition name so they never pass for the installed app. A tester channel slots in here. */
export const BUILD_EDITION: string | null = import.meta.env.DEV ? "Dev" : null;

if (BUILD_EDITION) document.documentElement.dataset.rfBuild = BUILD_EDITION.toLowerCase();
