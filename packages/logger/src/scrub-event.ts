import { maskText, redact } from "./redact"

interface Crumb {
  message?: string
  data?: Record<string, unknown>
}

/** The part of a sentry error event that can carry guest data. Structural, so the bun and nextjs sdks both fit. */
export interface ScrubbableEvent {
  message?: string
  exception?: { values?: Array<{ value?: string }> }
  extra?: Record<string, unknown>
  request?: { data?: unknown; cookies?: unknown; headers?: unknown; query_string?: unknown }
  breadcrumbs?: Crumb[]
}

const PARAMS = /\nparams: [\s\S]*$/

/** Drops drizzle query params from error messages, masks phone and email shaped text and blanks guest data keys, before anything leaves for GlitchTip. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const text = (value: string | undefined) => (value === undefined ? value : maskText(value.replace(PARAMS, "")))
  for (const exception of event.exception?.values ?? []) exception.value = text(exception.value)
  if (event.message) event.message = text(event.message)
  if (event.extra) event.extra = redact(event.extra) as T["extra"]
  if (event.request)
    event.request = {
      ...event.request,
      data: undefined,
      cookies: undefined,
      headers: undefined,
      query_string: undefined,
    }
  event.breadcrumbs = event.breadcrumbs?.map((crumb) => ({
    ...crumb,
    message: text(crumb.message),
    data: crumb.data && (redact(crumb.data) as typeof crumb.data),
  }))
  return event
}
