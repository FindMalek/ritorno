import { SpanStatusCode, trace } from "@opentelemetry/api"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http"
import { NodeSDK } from "@opentelemetry/sdk-node"
import type { ApiEnv } from "@ritorno/env/api"
import { logger } from "@ritorno/logger"

const FLUSH_MS = 2000
const MAX_BATCH = 100

type OpenObserveEnv = Pick<
  ApiEnv,
  "OPENOBSERVE_URL" | "OPENOBSERVE_ORG" | "OPENOBSERVE_USER" | "OPENOBSERVE_PASSWORD" | "DEPLOY_ENV"
>

const stream = (env: OpenObserveEnv) => (env.DEPLOY_ENV.startsWith("pr-") ? env.DEPLOY_ENV : "default")

function authorization(env: OpenObserveEnv) {
  return `Basic ${Buffer.from(`${env.OPENOBSERVE_USER}:${env.OPENOBSERVE_PASSWORD}`).toString("base64")}`
}

/**
 * Wraps the logger's `write`: json lines still go to stdout and are also posted, in batches, to the `logs` stream of
 * OpenObserve with the service and the deploy env, so staging and production stay apart. A failed post drops the batch
 * silently, since logging it would log again, and one post at a time is in flight, a batch is dropped while the previous one is still pending.
 */
export function shipLogs(env: OpenObserveEnv, service: string, write: (line: string) => void, send = fetch) {
  let batch: Array<Record<string, unknown>> = []
  let inFlight = false
  const flush = () => {
    if (!batch.length) return
    const body = JSON.stringify(batch)
    batch = []
    if (inFlight) return
    inFlight = true
    void send(`${env.OPENOBSERVE_URL}/api/${env.OPENOBSERVE_ORG}/${stream(env)}/_json`, {
      method: "POST",
      headers: { Authorization: authorization(env), "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(5000),
    })
      .catch(() => undefined)
      .finally(() => {
        inFlight = false
      })
  }
  setInterval(flush, FLUSH_MS).unref()
  return (line: string) => {
    write(line)
    if (!line.startsWith("{")) return
    try {
      batch.push({ ...JSON.parse(line), service, env: env.DEPLOY_ENV })
    } catch {
      return
    }
    if (batch.length >= MAX_BATCH) flush()
  }
}

/** Sends traces and logs of the api or the worker to OpenObserve. Does nothing until `OPENOBSERVE_URL`, user and password are set. */
export function startOpenObserve(env: ApiEnv, service = "api") {
  if (!env.OPENOBSERVE_URL || !env.OPENOBSERVE_USER || !env.OPENOBSERVE_PASSWORD) return
  new NodeSDK({
    serviceName: service,
    traceExporter: new OTLPTraceExporter({
      url: `${env.OPENOBSERVE_URL}/api/${env.OPENOBSERVE_ORG}/v1/traces`,
      headers: {
        Authorization: authorization(env),
        ...(env.DEPLOY_ENV.startsWith("pr-") ? { "stream-name": env.DEPLOY_ENV } : {}),
      },
    }),
  }).start()
  logger.configure({ write: shipLogs(env, service, (line) => process.stdout.write(`${line}\n`)) })
}

/** oRPC interceptor: one span per request. */
export async function traceCall<T>({
  next,
  request,
}: {
  next: () => Promise<T>
  request: { method: string; url: URL }
}): Promise<T> {
  return trace.getTracer("api").startActiveSpan(`${request.method} ${request.url.pathname}`, async (span) => {
    try {
      return await next()
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR })
      throw error
    } finally {
      span.end()
    }
  })
}
