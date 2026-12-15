import {loadSiteName} from '@/lib/sanity/load'
import {SiteShell} from '@/components/SiteShell'

export default async function SiteLayout({children}: {children: React.ReactNode}) {
  const name = await loadSiteName()

  return <SiteShell name={name}>{children}</SiteShell>
}
