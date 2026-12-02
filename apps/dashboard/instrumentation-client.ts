import { sentryOptions } from "@ritorno/logger/scrub"
import * as Sentry from "@sentry/nextjs"

Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_GLITCHTIP_DSN, process.env.NEXT_PUBLIC_DEPLOY_ENV))
