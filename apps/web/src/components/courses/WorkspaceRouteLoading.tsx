/**
 * Instant fallback for workspace routes (`loading.tsx`). Next.js prefetches it
 * with the link, so a click swaps to this skeleton immediately while the
 * server renders the real page. It announces itself politely to screen readers
 * and only pulses when the user has not asked for reduced motion.
 */
export function WorkspaceRouteLoading() {
  const bar = "rounded-[8px] bg-[#E9E6DF] motion-safe:animate-pulse";
  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-busy="true"
      className="flex flex-1 flex-col gap-6 bg-[#F7F5F0] px-4 py-8 focus:outline-none sm:px-8"
    >
      <p role="status" className="sr-only">
        Loading workspace…
      </p>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className={`${bar} h-3 w-32`} />
        <div className={`${bar} h-7 w-72 max-w-full`} />
        <div className={`${bar} h-4 w-96 max-w-full`} />
      </div>
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-[20px] border border-[#E4E2DC] bg-white p-6"
          >
            <div className={`${bar} h-4 w-2/3`} />
            <div className={`${bar} h-3 w-full`} />
            <div className={`${bar} h-3 w-5/6`} />
            <div className={`${bar} mt-2 h-9 w-32`} />
          </div>
        ))}
      </div>
    </main>
  );
}
