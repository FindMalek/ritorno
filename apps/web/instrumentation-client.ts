const dsn = process.env.NEXT_PUBLIC_GLITCHTIP_DSN
const environment = process.env.NEXT_PUBLIC_DEPLOY_ENV

// The SDK is ~150 KB gzipped: load it only when error reporting is configured, and after the page is idle.
if (dsn) {
  const start = () =>
    void Promise.all([import("@sentry/nextjs"), import("@ritorno/logger/scrub")]).then(([Sentry, { scrubEvent }]) =>
      Sentry.init({ dsn, environment, beforeSend: scrubEvent }),
    )
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 4000 })
  else setTimeout(start, 2000)
}
