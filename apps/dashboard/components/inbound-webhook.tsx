"use client"

import { errorMessage } from "@ritorno/orpc/errors"
import { orpc } from "@ritorno/orpc/react"
import { Button } from "@ritorno/ui/components/button"
import { ConfirmDialog } from "@ritorno/ui/components/confirm-dialog"
import { FormSection } from "@ritorno/ui/components/form-section"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

function CopyField({ label, value, done }: { label: string; value: string; done: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    toast.success(done)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-medium text-sm">{label}</span>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <bdi dir="ltr" className="min-w-0 flex-1 break-all rounded-lg border bg-muted px-3 py-2 font-mono text-xs">
          {value}
        </bdi>
        <Button variant="outline" onClick={copy} className="min-h-11 sm:min-h-0">
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {label}
        </Button>
      </div>
    </div>
  )
}

/** The owner's key for Sheets, Zapier and Make. The key is in this component's state only, so it is gone on reload. */
export function InboundWebhook() {
  const t = useTranslations("inboundWebhook")
  const locale = useLocale()
  const queryClient = useQueryClient()
  const [shown, setShown] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<"rotate" | "revoke" | null>(null)
  const status = useQuery(orpc.hotel.inboundKey.status.queryOptions())
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.hotel.inboundKey.key() })
  const rotate = useMutation(
    orpc.hotel.inboundKey.rotate.mutationOptions({
      onSuccess: async ({ key }) => {
        setConfirm(null)
        setShown(key)
        await refresh()
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  )
  const revoke = useMutation(
    orpc.hotel.inboundKey.revoke.mutationOptions({
      onSuccess: async () => {
        setConfirm(null)
        setShown(null)
        await refresh()
        toast.success(t("revoked"))
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  )
  const createdAt = status.data?.createdAt
  const has = !!createdAt

  return (
    <FormSection title={t("title")} description={t("description")}>
      {status.data && (
        <>
          <CopyField label={t("url")} value={status.data.url} done={t("copied")} />
          {shown ? (
            <div className="flex flex-col gap-2 rounded-xl border border-primary/40 p-3">
              <CopyField label={t("key")} value={shown} done={t("copied")} />
              <p className="text-pretty text-muted-foreground text-sm">{t("shownOnce")}</p>
            </div>
          ) : (
            <p className="text-pretty text-muted-foreground text-sm">
              {has
                ? t("created", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(createdAt) })
                : t("none")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={has ? "outline" : "default"}
              className="min-h-11 sm:min-h-0"
              loading={rotate.isPending}
              onClick={() => (has ? setConfirm("rotate") : rotate.mutate())}
            >
              {has ? t("rotate") : t("create")}
            </Button>
            {has && (
              <Button variant="outline" className="min-h-11 sm:min-h-0" onClick={() => setConfirm("revoke")}>
                {t("revoke")}
              </Button>
            )}
          </div>
        </>
      )}
      <ConfirmDialog
        open={confirm === "rotate"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("rotateTitle")}
        description={t("rotateText")}
        confirmLabel={t("rotate")}
        cancelLabel={t("cancel")}
        pending={rotate.isPending}
        onConfirm={() => rotate.mutate()}
      />
      <ConfirmDialog
        open={confirm === "revoke"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("revokeTitle")}
        description={t("revokeText")}
        confirmLabel={t("revoke")}
        cancelLabel={t("cancel")}
        destructive
        pending={revoke.isPending}
        onConfirm={() => revoke.mutate()}
      />
    </FormSection>
  )
}
