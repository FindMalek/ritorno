/** Sections of the staff guide (`apps/docs/content/docs/guide`) that a page links to, as page and heading anchor. */
export const GUIDE_SECTIONS = {
  qr: "manager#print-your-qr-codes",
  import: "manager#import-a-guest-list",
  offers: "manager#offers",
  campaigns: "manager#campaigns",
} as const

export type GuideSection = keyof typeof GUIDE_SECTIONS

/** The guide on the docs site, or one section of it. */
export function guideHref(docsUrl: string, section?: GuideSection): string {
  const base = `${docsUrl.replace(/\/$/, "")}/docs/guide`
  return section ? `${base}/${GUIDE_SECTIONS[section]}` : base
}
