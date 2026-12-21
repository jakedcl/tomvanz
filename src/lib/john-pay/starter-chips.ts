import type {DatasetFilter} from '@/lib/john-pay/unified-search-logic'

/** Quick suggestion pills set the unified search query (diverse datasets). */
export type PayStarterChip = {label: string; query: string}

const BY_DATASET: Record<DatasetFilter, PayStarterChip[]> = {
  all: [
    {label: 'Apple', query: 'Apple'},
    {label: 'NYPD', query: 'NYPD'},
    {label: 'Pilots', query: 'Pilots'},
    {label: 'Oiler', query: 'Oiler'},
    {label: 'NASA', query: 'NASA'},
    {label: 'NYU Langone', query: 'NYU Langone'},
  ],
  company: [
    {label: 'Apple', query: 'Apple'},
    {label: 'Google', query: 'Google'},
    {label: 'Con Edison', query: 'Consolidated Edison'},
    {label: 'Goldman Sachs', query: 'Goldman Sachs'},
    {label: 'United Airlines', query: 'United Airlines'},
  ],
  job: [
    {label: 'Pilots', query: 'Pilot'},
    {label: 'Nurse', query: 'Nurse'},
    {label: 'Electrician', query: 'Electrician'},
    {label: 'Plumber', query: 'Plumber'},
    {label: 'Software', query: 'Software'},
  ],
  nyc: [
    {label: 'NYPD', query: 'NYPD'},
    {label: 'FDNY', query: 'FDNY'},
    {label: 'Oiler', query: 'Oiler'},
    {label: 'Sanitation', query: 'Sanitation'},
    {label: 'Teacher', query: 'Teacher'},
  ],
  federal: [
    {label: 'NASA', query: 'NASA'},
    {label: 'FAA', query: 'FAA'},
    {label: 'VA', query: 'VA'},
    {label: 'IRS', query: 'IRS'},
    {label: 'Forest Service', query: 'Forest Service'},
  ],
  nonprofit: [
    {label: 'NYU Langone', query: 'NYU Langone'},
    {label: 'Princeton', query: 'Princeton'},
    {label: 'Mayo Clinic', query: 'Mayo Clinic'},
    {label: 'Sloan-Kettering', query: 'Memorial Sloan'},
    {label: 'Red Cross', query: 'Red Cross'},
  ],
}

export function starterChipsForDataset(dataset: DatasetFilter): PayStarterChip[] {
  return BY_DATASET[dataset] ?? BY_DATASET.all
}

/** @deprecated use starterChipsForDataset */
export const PAY_STARTER_CHIPS = BY_DATASET.all