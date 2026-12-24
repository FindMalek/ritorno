"use client"

import { useTranslations } from "next-intl"
import { createContext, useContext } from "react"
import { type GuideSection, guideHref } from "@/lib/guide"

const DocsUrl = createContext("")

/** Gives every client part of the shell the docs origin, which the server reads per request. */
export const GuideProvider = DocsUrl.Provider

export function useGuideHref(section?: GuideSection): string {
  return guideHref(useContext(DocsUrl), section)
}

/** "How does this work?" at the end of a page description, opening the matching guide section. */
export function GuideLink({ section }: { section: GuideSection }) {
  const t = useTranslations("shell")
  return (
    <a
      href={useGuideHref(section)}
      target="_blank"
      rel="noreferrer"
      className="whitespace-nowrap underline underline-offset-4 hover:text-foreground"
    >
      {t("howItWorks")}
    </a>
  )
}
