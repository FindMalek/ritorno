import type { ApiEnv } from "@ritorno/env/api"
import { errorSummary } from "@ritorno/logger"
import { scrubEvent } from "@ritorno/logger/scrub"
import * as Sentry from "@sentry/bun"

export function initSentry(env: ApiEnv) {
  Sentry.init({ dsn: env.GLITCHTIP_DSN, environment: env.DEPLOY_ENV, beforeSend: scrubEvent })
}

/** A failed job goes to GlitchTip with its name and id only: the payload and the raw error can hold guest data. */
export function captureJobFailure(name: string, id: string, error: unknown) {
  const { name: errorName, code } = errorSummary(error)
  console.error("job failed", { job: name, jobId: id, error: errorName, code })
  Sentry.captureException(new Error(`job ${name} failed (${errorName}${code ? ` ${code}` : ""})`), {
    tags: { job: name, jobId: id },
  })
}
