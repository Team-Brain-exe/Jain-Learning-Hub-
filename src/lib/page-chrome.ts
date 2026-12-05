import { isLessonPlayerPath } from "./player-path";

export interface PageChrome {
  /** Site header (the lesson player brings its own bar). */
  header: boolean;
  /** Site footer: only on pages people browse, not on task pages. */
  footer: boolean;
  /** Compact course search in the header. Off where the page has its own search, or in workspaces. */
  search: boolean;
  /** Workspace name shown in the header in place of search. */
  context?: string;
}

const BROWSING = [
  /^\/$/,
  /^\/courses(\/.*)?$/,
  /^\/about\/?$/,
  /^\/become-a-creator\/?$/,
  /^\/certificates\/[^/]+\/?$/,
];

/** Pages that draw their own full-screen layout (the split sign-in, register and verify pages). */
const FULL_SCREEN = [/^\/(login|register)\/?$/, /^\/verify(\/.*)?$/];

const WORKSPACES: [RegExp, string][] = [
  [/^\/creator(\/|$)/, "Creator Studio"],
  [/^\/faculty(\/|$)/, "Faculty review"],
  [/^\/admin(\/|$)/, "Admin"],
];

/** Which shared chrome a page gets, decided in one place for the header, footer and root layout. */
export function pageChrome(pathname: string): PageChrome {
  if (isLessonPlayerPath(pathname) || FULL_SCREEN.some((re) => re.test(pathname)))
    return { header: false, footer: false, search: false };
  const context = WORKSPACES.find(([re]) => re.test(pathname))?.[1];
  const catalogue = /^\/courses\/?$/.test(pathname);
  return {
    header: true,
    footer: BROWSING.some((re) => re.test(pathname)),
    search: !catalogue && !context,
    ...(context ? { context } : {}),
  };
}
