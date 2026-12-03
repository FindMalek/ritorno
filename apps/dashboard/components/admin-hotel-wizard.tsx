"use client"

import { HOTEL_LANGUAGES, type HotelLanguage, LOGO_MAX_BYTES, LOGO_TYPES } from "@ritorno/common/hotel"
import { PROMO_CODE_PATTERN } from "@ritorno/common/offers"
import { hotelCreateSchema } from "@ritorno/common/schemas"
import { errorMessage } from "@ritorno/orpc/errors"
import { orpc } from "@ritorno/orpc/react"
import { Button } from "@ritorno/ui/components/button"
import { InlineAlert } from "@ritorno/ui/components/inline-alert"
import { StickyFormActions } from "@ritorno/ui/components/sticky-form-actions"
import { cn } from "@ritorno/ui/lib/utils"
import { useMutation, useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, ArrowRightIcon, CheckCircle2Icon, CheckIcon, LoaderCircleIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { AdminCaptureLink } from "@/components/admin-capture-link"
import { AdminInput, AdminSelect, ColorInput, isHex } from "@/components/admin-fields"
import { CapturePreview, InvitePreview } from "@/components/hotel-previews"
import { PageHeader } from "@/components/page-header"
import { slugOf, TIMEZONES } from "@/lib/admin"

const STEPS = ["basics", "branding", "languages", "offer", "owner"] as const
type Step = (typeof STEPS)[number]

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

interface Values {
  name: string
  slug: string
  slugTouched: boolean
  displayName: string
  primaryColor: string
  accentColor: string
  language: HotelLanguage
  timezone: string
  replyTo: string
  offerTitle: string
  offerText: string
  offerCode: string
  ownerEmail: string
}

const INITIAL: Values = {
  name: "",
  slug: "",
  slugTouched: false,
  displayName: "",
  primaryColor: "#0a7c66",
  accentColor: "#f2b134",
  language: "fr",
  timezone: "Africa/Tunis",
  replyTo: "",
  offerTitle: "",
  offerText: "",
  offerCode: "WELCOME",
  ownerEmail: "",
}

type Errors = Partial<
  Record<"name" | "slug" | "primaryColor" | "accentColor" | "replyTo" | "offerCode" | "ownerEmail", string>
>

const EMAIL = hotelCreateSchema.shape.ownerEmail

interface Created {
  hotelId: string
  capturePageUrl: string
  inviteUrl: string
  emailed: boolean
  logoFailed: boolean
  hasOffer: boolean
}

export function AdminHotelWizard() {
  const t = useTranslations("adminWizard")
  const tHotel = useTranslations("adminHotel")
  const [step, setStep] = useState<Step>("basics")
  const [values, setValues] = useState<Values>(INITIAL)
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({})
  const [slugToCheck, setSlugToCheck] = useState("")
  const [logo, setLogo] = useState<File | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  const [sending, setSending] = useState(false)
  const [focusProblem, setFocusProblem] = useState(false)
  const [focusStep, setFocusStep] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const stepTitle = useRef<HTMLHeadingElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const index = STEPS.indexOf(step)
  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }))

  useEffect(() => {
    const slug = values.slug
    if (!SLUG.test(slug)) return void setSlugToCheck("")
    const timer = setTimeout(() => setSlugToCheck(slug), 350)
    return () => clearTimeout(timer)
  }, [values.slug])

  useEffect(() => {
    if (!logo) return void setLogoUrl(null)
    const url = URL.createObjectURL(logo)
    setLogoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  useEffect(() => {
    if (!focusProblem) return
    setFocusProblem(false)
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [focusProblem])

  useEffect(() => {
    if (!focusStep) return
    setFocusStep(false)
    stepTitle.current?.focus()
  }, [focusStep])

  const availability = useQuery({
    ...orpc.admin.hotels.slugAvailable.queryOptions({ input: { slug: slugToCheck } }),
    enabled: slugToCheck !== "" && slugToCheck === values.slug,
  })
  const checking = SLUG.test(values.slug) && (slugToCheck !== values.slug || availability.isFetching)
  const taken = slugToCheck === values.slug && availability.data?.available === false

  const errors: Errors = {}
  if (!values.name.trim()) errors.name = t("errors.name")
  if (!values.slug) errors.slug = t("errors.slug")
  else if (!SLUG.test(values.slug)) errors.slug = t("errors.slugFormat")
  else if (taken) errors.slug = t("errors.slugTaken")
  if (values.primaryColor && !isHex(values.primaryColor)) errors.primaryColor = t("errors.color")
  if (values.accentColor && !isHex(values.accentColor)) errors.accentColor = t("errors.color")
  if (values.replyTo.trim() && !EMAIL.safeParse(values.replyTo.trim()).success) errors.replyTo = t("errors.email")
  if (values.offerTitle.trim() && !PROMO_CODE_PATTERN.test(values.offerCode.trim().toUpperCase()))
    errors.offerCode = t("errors.offerCode")
  if (!EMAIL.safeParse(values.ownerEmail.trim()).success) errors.ownerEmail = t("errors.email")

  const stepFields: Record<Step, (keyof Errors)[]> = {
    basics: ["name", "slug"],
    branding: ["primaryColor", "accentColor"],
    languages: ["replyTo"],
    offer: ["offerCode"],
    owner: ["ownerEmail"],
  }
  const shown = (field: keyof Errors) => (touched[field] || (field === "slug" && taken) ? errors[field] : undefined)
  const blur = (field: keyof Errors) => () => setTouched((current) => ({ ...current, [field]: true }))
  const stepValid = (current: Step) =>
    stepFields[current].every((field) => !errors[field]) && !(current === "basics" && checking)

  const logoSet = useMutation(orpc.admin.hotels.logoSet.mutationOptions())
  const create = useMutation(
    orpc.admin.hotels.create.mutationOptions({
      onError: (error) => toast.error(errorMessage(error)),
    }),
  )

  async function send() {
    setSending(true)
    try {
      await sendNow()
    } finally {
      setSending(false)
    }
  }

  async function sendNow() {
    const title = values.offerTitle.trim()
    const result = await create.mutateAsync({
      name: values.name.trim(),
      slug: values.slug,
      ownerEmail: values.ownerEmail.trim(),
      displayName: values.displayName.trim() || undefined,
      primaryColor: values.primaryColor || undefined,
      accentColor: values.accentColor || undefined,
      replyToEmail: values.replyTo.trim() || undefined,
      defaultLanguage: values.language,
      timezone: values.timezone,
      logo: logo ? { type: logo.type, size: logo.size } : undefined,
      firstOffer: title
        ? { title, text: values.offerText.trim(), promoCode: values.offerCode.trim().toUpperCase() }
        : undefined,
    })
    let logoFailed = false
    if (logo && result.logoUpload) {
      try {
        const put = await fetch(result.logoUpload.url, {
          method: "PUT",
          headers: result.logoUpload.headers,
          body: logo,
        })
        if (!put.ok) throw new Error("upload failed")
        await logoSet.mutateAsync({ id: result.hotel.id, key: result.logoUpload.key })
      } catch {
        logoFailed = true
      }
    }
    setCreated({
      hotelId: result.hotel.id,
      capturePageUrl: result.capturePageUrl,
      inviteUrl: result.invitation.url,
      emailed: result.invitation.emailed,
      logoFailed,
      hasOffer: result.offerId !== null,
    })
  }

  const touchFields = (fields: (keyof Errors)[]) =>
    setTouched((current) => ({ ...current, ...Object.fromEntries(fields.map((field) => [field, true])) }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    // one screen on desktop checks every field, a phone one step at a time
    const mobile = !window.matchMedia("(min-width: 768px)").matches
    const checked = mobile ? [step] : STEPS
    const bad = checked.find((item) => !stepValid(item))
    if (bad) {
      touchFields(checked.flatMap((item) => stepFields[item]))
      setStep(bad)
      setFocusProblem(true)
      return
    }
    if (mobile && step !== "owner") {
      setStep(STEPS[index + 1] ?? "owner")
      setFocusStep(true)
      return
    }
    void send().catch(() => undefined)
  }

  function pickLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (!LOGO_TYPES[file.type] || file.size > LOGO_MAX_BYTES) return void setLogoError(t("errors.logo"))
    setLogoError(null)
    setLogo(file)
  }

  const look = {
    name: values.displayName.trim() || values.name,
    logo: logoUrl,
    primaryColor: values.primaryColor,
    accentColor: values.accentColor,
    language: values.language,
  }

  const slugHint = checking
    ? t("slugChecking")
    : SLUG.test(values.slug) && !taken && slugToCheck === values.slug
      ? t("slugFree", { slug: values.slug })
      : t("slugHint")

  const another = () => {
    setValues(INITIAL)
    setTouched({})
    setSlugToCheck("")
    setLogo(null)
    setLogoError(null)
    setStep("basics")
    setCreated(null)
  }

  if (created)
    return (
      <>
        <PageHeader title={t("done.title")} description={t("done.description")} />
        <div className="p-4 md:p-6">
          <HotelCreated created={created} onAnother={another} />
        </div>
      </>
    )

  const here = (item: Step) => (item === step ? undefined : "max-md:hidden")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="p-4 md:p-6">
        <form
          ref={form}
          onSubmit={submit}
          noValidate
          className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-12"
        >
          <div className="flex flex-col gap-6">
            <nav aria-label={t("steps")} className="md:hidden">
              <p className="text-muted-foreground text-sm" aria-live="polite">
                {t("stepOf", { current: index + 1, total: STEPS.length })} · {t(`step.${step}.title`)}
              </p>
              <ol className="mt-2 flex gap-2">
                {STEPS.map((item, position) => (
                  <li key={item} aria-current={item === step ? "step" : undefined} className="flex-1">
                    <span
                      className={cn("block h-1 rounded-full", position <= index ? "bg-primary" : "bg-border")}
                      aria-hidden
                    />
                    <span className="sr-only">{t(`step.${item}.title`)}</span>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="flex max-w-xl flex-col gap-8 md:gap-10">
              <section className={cn("flex flex-col gap-5", here("basics"))} aria-labelledby="wizard-basics">
                <StepTitle id="wizard-basics" step="basics" focusRef={step === "basics" ? stepTitle : undefined} />
                <AdminInput
                  label={t("name")}
                  hint={t("nameHint")}
                  required
                  error={shown("name")}
                  value={values.name}
                  maxLength={80}
                  autoComplete="off"
                  enterKeyHint="next"
                  onBlur={blur("name")}
                  onChange={(event) => {
                    const name = event.target.value
                    setValues((current) => ({
                      ...current,
                      name,
                      slug: current.slugTouched ? current.slug : slugOf(name),
                    }))
                  }}
                />
                <div className="flex flex-col gap-1.5">
                  <AdminInput
                    label={t("slug")}
                    hint={slugHint}
                    required
                    error={shown("slug")}
                    value={values.slug}
                    maxLength={60}
                    dir="ltr"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    onBlur={blur("slug")}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        slug: event.target.value.toLowerCase(),
                        slugTouched: true,
                      }))
                    }
                  />
                  <p className="flex items-center gap-1.5 text-muted-foreground text-xs" aria-live="polite">
                    {checking ? (
                      <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden />
                    ) : SLUG.test(values.slug) && !taken && slugToCheck === values.slug ? (
                      <CheckCircle2Icon className="size-3.5 text-success" aria-hidden />
                    ) : null}
                    <span dir="ltr" className="truncate">
                      /h/{values.slug || "…"}
                    </span>
                  </p>
                </div>
              </section>

              <section className={cn("flex flex-col gap-5", here("branding"))} aria-labelledby="wizard-branding">
                <StepTitle
                  id="wizard-branding"
                  step="branding"
                  focusRef={step === "branding" ? stepTitle : undefined}
                />
                <AdminInput
                  label={t("displayName")}
                  hint={t("displayNameHint")}
                  value={values.displayName}
                  placeholder={values.name}
                  maxLength={80}
                  autoComplete="off"
                  onChange={(event) => set("displayName", event.target.value)}
                />
                <div className="flex flex-col gap-2">
                  <span className="font-medium text-sm">{t("logo")}</span>
                  <div className="flex items-center gap-4">
                    {logoUrl ? (
                      // biome-ignore lint/performance/noImgElement: a local preview of the picked file
                      <img
                        src={logoUrl}
                        alt=""
                        className="size-16 shrink-0 rounded-lg border bg-card object-contain p-1"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="grid size-16 shrink-0 place-items-center rounded-lg border border-dashed bg-muted font-heading font-semibold text-muted-foreground text-xl"
                      >
                        {values.name.trim().slice(0, 1).toUpperCase() || "·"}
                      </span>
                    )}
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" onClick={() => picker.current?.click()}>
                          {logo ? t("logoReplace") : t("logoUpload")}
                        </Button>
                        {logo ? (
                          <Button type="button" variant="ghost" onClick={() => setLogo(null)}>
                            {t("logoRemove")}
                          </Button>
                        ) : null}
                      </div>
                      <p
                        className={cn("text-sm", logoError ? "text-destructive" : "text-muted-foreground")}
                        role={logoError ? "alert" : undefined}
                      >
                        {logoError ?? (logo ? logo.name : t("logoHint"))}
                      </p>
                    </div>
                  </div>
                  <input
                    ref={picker}
                    type="file"
                    accept={Object.keys(LOGO_TYPES).join(",")}
                    className="sr-only"
                    tabIndex={-1}
                    aria-label={t("logoUpload")}
                    onChange={pickLogo}
                  />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <ColorInput
                    label={t("primaryColor")}
                    value={values.primaryColor}
                    placeholder="#0a7c66"
                    error={shown("primaryColor")}
                    onChange={(value) => {
                      set("primaryColor", value)
                      blur("primaryColor")()
                    }}
                  />
                  <ColorInput
                    label={t("accentColor")}
                    value={values.accentColor}
                    placeholder="#f2b134"
                    error={shown("accentColor")}
                    onChange={(value) => {
                      set("accentColor", value)
                      blur("accentColor")()
                    }}
                  />
                </div>
              </section>

              <section className={cn("flex flex-col gap-5", here("languages"))} aria-labelledby="wizard-languages">
                <StepTitle
                  id="wizard-languages"
                  step="languages"
                  focusRef={step === "languages" ? stepTitle : undefined}
                />
                <AdminSelect
                  label={t("language")}
                  hint={t("languageHint")}
                  value={values.language}
                  onValueChange={(value) => set("language", value)}
                  options={HOTEL_LANGUAGES.map((value) => ({ value, label: tHotel(`languages.${value}`) }))}
                />
                <AdminSelect
                  label={t("timezone")}
                  hint={t("timezoneHint")}
                  value={values.timezone}
                  onValueChange={(value) => set("timezone", value)}
                  options={TIMEZONES.map((value) => ({ value, label: value.replace("_", " ") }))}
                />
                <AdminInput
                  label={t("replyTo")}
                  hint={t("replyToHint")}
                  error={shown("replyTo")}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  dir="ltr"
                  value={values.replyTo}
                  onBlur={blur("replyTo")}
                  onChange={(event) => set("replyTo", event.target.value)}
                />
              </section>

              <section className={cn("flex flex-col gap-5", here("offer"))} aria-labelledby="wizard-offer">
                <StepTitle id="wizard-offer" step="offer" focusRef={step === "offer" ? stepTitle : undefined} />
                <AdminInput
                  label={t("offerTitle")}
                  hint={t("offerTitleHint")}
                  value={values.offerTitle}
                  maxLength={80}
                  autoComplete="off"
                  onChange={(event) => set("offerTitle", event.target.value)}
                />
                {values.offerTitle.trim() ? (
                  <>
                    <AdminInput
                      label={t("offerText")}
                      value={values.offerText}
                      maxLength={400}
                      autoComplete="off"
                      onChange={(event) => set("offerText", event.target.value)}
                    />
                    <AdminInput
                      label={t("offerCode")}
                      hint={t("offerCodeHint")}
                      error={shown("offerCode")}
                      value={values.offerCode}
                      maxLength={24}
                      dir="ltr"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      onBlur={blur("offerCode")}
                      onChange={(event) => set("offerCode", event.target.value.toUpperCase())}
                    />
                  </>
                ) : null}
              </section>

              <section className={cn("flex flex-col gap-5", here("owner"))} aria-labelledby="wizard-owner">
                <StepTitle id="wizard-owner" step="owner" focusRef={step === "owner" ? stepTitle : undefined} />
                <AdminInput
                  label={t("ownerEmail")}
                  hint={t("ownerHint")}
                  required
                  error={shown("ownerEmail")}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  enterKeyHint="done"
                  dir="ltr"
                  value={values.ownerEmail}
                  onBlur={blur("ownerEmail")}
                  onChange={(event) => set("ownerEmail", event.target.value)}
                />
                <p className="text-pretty text-muted-foreground text-sm">{t("afterCreate")}</p>
              </section>
            </div>

            <StickyFormActions className="md:justify-start">
              <Button
                type="submit"
                loading={sending}
                disabled={sending}
                className={cn(step !== "owner" && "max-md:hidden")}
              >
                {t("create")}
              </Button>
              {step !== "owner" && (
                <Button type="submit" loading={sending} disabled={sending} className="md:hidden">
                  {t("next")}
                  <ArrowRightIcon data-icon="inline-end" className="rtl:rotate-180" />
                </Button>
              )}
              {index > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="md:hidden"
                  onClick={() => {
                    setStep(STEPS[index - 1] ?? "basics")
                    setFocusStep(true)
                  }}
                >
                  <ArrowLeftIcon data-icon="inline-start" className="rtl:rotate-180" />
                  {t("back")}
                </Button>
              )}
            </StickyFormActions>
          </div>

          <aside
            className={cn("lg:sticky lg:top-20 lg:self-start", step === "basics" && "max-lg:hidden")}
            aria-label={t("preview")}
          >
            <p className="mb-3 text-center text-muted-foreground text-xs lg:text-start">
              <span className={cn(step === "owner" && "max-md:hidden")}>{t("previewCapture")}</span>
              {step === "owner" && <span className="md:hidden">{t("previewInvite")}</span>}
            </p>
            <CapturePreview look={look} className={cn(step === "owner" && "max-md:hidden")} />
            {step === "owner" && <InvitePreview look={look} email={values.ownerEmail} className="md:hidden" />}
          </aside>
        </form>
      </div>
    </>
  )
}

function StepTitle({ id, step, focusRef }: { id: string; step: Step; focusRef?: React.Ref<HTMLHeadingElement> }) {
  const t = useTranslations("adminWizard")
  return (
    <div className="flex flex-col gap-1">
      <h2 id={id} ref={focusRef} tabIndex={-1} className="text-h3 outline-none">
        {t(`step.${step}.title`)}
      </h2>
      <p className="text-pretty text-muted-foreground">{t(`step.${step}.description`)}</p>
    </div>
  )
}

function HotelCreated({ created, onAnother }: { created: Created; onAnother: () => void }) {
  const t = useTranslations("adminWizard")
  const next = [created.hasOffer ? null : t("done.nextOffer"), t("done.nextPrint"), t("done.nextTest")].filter(
    (item): item is string => item !== null,
  )
  return (
    <div className="flex max-w-xl flex-col gap-6" role="status">
      <section className="flex flex-col gap-2" aria-labelledby="done-qr">
        <h3 id="done-qr" className="font-medium">
          {t("done.qrTitle")}
        </h3>
        <p className="text-muted-foreground text-sm">{t("done.qrHint")}</p>
        <AdminCaptureLink url={created.capturePageUrl} />
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="done-invite">
        <h3 id="done-invite" className="font-medium">
          {t("done.inviteTitle")}
        </h3>
        <InlineAlert tone={created.emailed ? "success" : "warning"}>
          {created.emailed ? t("done.inviteSent") : t("done.inviteNotSent")}
        </InlineAlert>
        <p className="text-muted-foreground text-sm">{t("done.inviteHint")}</p>
        <AdminCaptureLink url={created.inviteUrl} />
      </section>

      {created.logoFailed ? <InlineAlert tone="warning">{t("done.logoFailed")}</InlineAlert> : null}

      <section className="flex flex-col gap-2" aria-labelledby="done-next">
        <h3 id="done-next" className="font-medium">
          {t("done.nextTitle")}
        </h3>
        <ul className="list-disc ps-5 text-pretty text-sm">
          {next.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button render={<Link href={`/admin/hotels/${created.hotelId}`} />} nativeButton={false}>
          {t("done.open")}
        </Button>
        <Button type="button" variant="outline" onClick={onAnother}>
          {t("done.another")}
        </Button>
      </div>
    </div>
  )
}
