import type {ReactNode} from 'react'

export function SourceLine({children}: {children: ReactNode}) {
  return <p className="jp-source-line">{children}</p>
}