/** Curated quick-start chips — short labels only (full names stay in search/profile). */
export type PayStarterChip =
  | {kind: 'company'; id: string; label: string}
  | {kind: 'job'; key: string; label: string}

export const PAY_STARTER_CHIPS: PayStarterChip[] = [
  {kind: 'company', id: 'apple-inc', label: 'Apple'},
  {kind: 'company', id: 'google-llc', label: 'Google'},
  {kind: 'company', id: 'amazon-com-services-llc', label: 'Amazon'},
  {kind: 'job', key: '15-1252.00::Software Engineer', label: 'Software Engineer'},
  {kind: 'job', key: '53-2012::Commercial pilots', label: 'Pilots'},
]