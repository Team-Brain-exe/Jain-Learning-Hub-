/** True for lesson-player URLs (/learn/<slug>/<lessonId>), which render without the site header/footer. Quiz and exam pages keep them. */
export function isLessonPlayerPath(pathname: string): boolean {
  const m = /^\/learn\/[^/]+\/([^/]+)\/?$/.exec(pathname);
  return !!m && m[1] !== "quiz" && m[1] !== "exam";
}
