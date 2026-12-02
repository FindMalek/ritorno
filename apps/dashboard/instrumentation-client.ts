import { scrubEvent } from "@ritorno/logger/scrub"
import * as Sentry from "@sentry/nextjs"

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_GLITCHTIP_DSN,
  environment: process.env.NEXT_PUBLIC_DEPLOY_ENV,
  beforeSend: scrubEvent,
})
