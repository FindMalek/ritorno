import { isDemoViewer } from "@ritorno/common/demo"
import { nextEnv } from "@ritorno/env/next"
import { QueryProvider } from "@ritorno/orpc/react"
import { SidebarInset, SidebarProvider } from "@ritorno/ui/components/sidebar"
import { getTranslations } from "next-intl/server"
import { AppSidebar } from "@/components/app-sidebar"
import { BottomTabs } from "@/components/bottom-tabs"
import { CommandPalette } from "@/components/command-palette"
import { DemoBanner } from "@/components/demo-banner"
import { FeedbackDialog } from "@/components/feedback-button"
import { GuideProvider } from "@/components/guide-link"
import { HotelSwitcher } from "@/components/hotel-switcher"
import { InboxBell } from "@/components/inbox-bell"
import { TopBar } from "@/components/top-bar"
import { ViewingBanner } from "@/components/viewing-banner"
import { call } from "@/lib/api"
import { viewedHotelId } from "@/lib/view-hotel"

/** `--app-header` is the sticky header height (top bar, plus the viewing or demo banner when it shows) that sticky table headers sit under. */
const SHELL_VARS =
  "[--bottom-nav-height:calc(3.5rem+env(safe-area-inset-bottom))] md:[--bottom-nav-height:0px] [--app-header:3.5rem] has-data-viewing-banner:[--app-header:6.5rem]"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("shell")
  const [me, { unread }, mine, hotel, viewedId] = await Promise.all([
    call((api) => api.me.get()),
    call((api) => api.inbox.list()),
    call((api) => api.hotel.mine()),
    call((api) => api.hotel.get().catch(() => null)),
    viewedHotelId(),
  ])
  const docsUrl = nextEnv().DOCS_URL
  const viewer = { admin: me.role === "admin", role: hotel ? mine.role : null }
  const current = hotel ? { name: hotel.displayName, logoKey: hotel.logoKey } : null
  const switcher = { current, hotels: mine.hotels, activeId: mine.activeId, isAdmin: me.role === "admin" }
  // A new query cache per hotel on screen: switching, or the admin opening or leaving one, drops every cached row.
  return (
    <GuideProvider value={docsUrl}>
      <QueryProvider key={hotel?.id ?? "none"} hotelId={hotel?.id ?? null}>
        <SidebarProvider className={SHELL_VARS}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:shadow-lg"
          >
            {t("skip")}
          </a>
          <AppSidebar me={me} viewer={viewer} switcher={switcher} />
          <SidebarInset id="main" className="min-w-0">
            <header className="sticky top-0 z-30 border-b bg-background pt-safe">
              <TopBar
                me={me}
                viewer={viewer}
                hotelName={current?.name ?? null}
                switcher={<HotelSwitcher {...switcher} />}
                bell={<InboxBell unread={unread} />}
              />
              {isDemoViewer(me.email) ? <DemoBanner /> : null}
              {viewedId && hotel ? <ViewingBanner hotelId={viewedId} hotelName={hotel.displayName} /> : null}
            </header>
            <div className="mx-auto w-full max-w-6xl flex-1 pb-nav">{children}</div>
          </SidebarInset>
          <BottomTabs viewer={viewer} unread={unread} />
          <CommandPalette viewer={viewer} />
          <FeedbackDialog />
        </SidebarProvider>
      </QueryProvider>
    </GuideProvider>
  )
}
