import type {DatasetFilter} from '@/lib/john-pay/unified-search-logic'

/** Quick suggestion pills set the unified search query (diverse datasets). */
export type PayStarterChip = {label: string; query: string}

const BY_DATASET: Record<DatasetFilter, PayStarterChip[]> = {
  all: [
    {label: 'Apple', query: 'Apple'},
    {label: 'NYPD', query: 'NYPD'},
    {label: 'MTA', query: 'MTA'},
    {label: 'Pilots', query: 'Pilots'},
    {label: 'Electrician', query: 'Electrician'},
    {label: 'NASA', query: 'NASA'},
  ],
  company: [
    {label: 'Apple', query: 'Apple'},
    {label: 'Google', query: 'Google'},
    {label: 'Con Edison', query: 'Con Edison'},
    {label: 'Goldman Sachs', query: 'Goldman Sachs'},
    {label: 'United Airlines', query: 'United Airlines'},
  ],
  exec: [
    {label: 'Apple', query: 'Apple'},
    {label: 'Tesla', query: 'Tesla'},
    {label: 'Con Edison', query: 'Con Edison'},
    {label: 'JPMorgan', query: 'JPMorgan'},
    {label: 'NVIDIA', query: 'NVIDIA'},
  ],
  job: [
    {label: 'Pilots', query: 'Pilot'},
    {label: 'Nurse', query: 'Nurse'},
    {label: 'Software', query: 'Software Developer'},
    {label: 'Data Scientist', query: 'Data Scientist'},
    {label: 'Accountant', query: 'Accountant'},
  ],
  union: [
    {label: 'Elevator', query: 'Elevator'},
    {label: 'Electrician', query: 'Electrician'},
    {label: 'FDNY', query: 'FDNY'},
    {label: 'UPS', query: 'UPS'},
    {label: 'Plumber', query: 'Plumber'},
  ],
  sports: [
    {label: 'Mahomes', query: 'Mahomes'},
    {label: 'Burrow', query: 'Burrow'},
    {label: 'Curry', query: 'Curry'},
    {label: 'LeBron', query: 'LeBron'},
    {label: 'Chiefs', query: 'Chiefs'},
  ],
  nyc: [
    {label: 'NYPD', query: 'NYPD'},
    {label: 'MTA', query: 'MTA'},
    {label: 'LIRR', query: 'LIRR'},
    {label: 'Port Authority', query: 'Port Authority'},
    {label: 'NJ Transit', query: 'NJ Transit'},
  ],
  federal: [
    {label: 'NASA', query: 'NASA'},
    {label: 'FAA', query: 'FAA'},
    {label: 'VA', query: 'VA'},
    {label: 'IRS', query: 'IRS'},
    {label: 'Forest Service', query: 'Forest Service'},
  ],
  healthcare: [
    {label: 'Physician', query: 'physician'},
    {label: 'Hospital', query: 'hospital'},
    {label: 'Pharmacist', query: 'Pharmacist'},
    {label: 'Nurse', query: 'Registered Nurse'},
    {label: 'Open Payments', query: 'Open Payments'},
  ],
  schools: [
    {label: 'NYC teacher', query: 'Teacher'},
    {label: 'Principal', query: 'Principal'},
    {label: 'College', query: 'University'},
    {label: 'CUNY', query: 'CUNY'},
    {label: 'Tuition', query: 'tuition'},
  ],
  politics: [
    {label: 'Mayor', query: 'Mayor'},
    {label: 'Governor', query: 'Governor'},
    {label: 'Congress', query: 'Congress'},
    {label: 'Senate', query: 'Senate'},
    {label: 'CFB', query: 'Campaign Finance'},
  ],
  zip: [
    {label: '10001', query: '10001'},
    {label: '10301', query: '10301'},
    {label: '11201', query: '11201'},
    {label: '07030', query: '07030'},
    {label: '19103', query: '19103'},
  ],
  nonprofit: [
    {label: 'Charity', query: 'charity'},
    {label: 'Red Cross', query: 'Red Cross'},
    {label: 'St. Jude', query: 'St Jude'},
    {label: 'NYU Langone', query: 'NYU Langone'},
    {label: 'Princeton', query: 'Princeton'},
  ],
  contracts: [
    {label: 'Lockheed', query: 'Lockheed'},
    {label: 'IBM', query: 'IBM'},
    {label: 'DoITT', query: 'Information Technology'},
    {label: 'USASpending', query: 'USASpending'},
    {label: 'Guidehouse', query: 'Guidehouse'},
  ],
  compare: [],
}

export function starterChipsForDataset(dataset: DatasetFilter): PayStarterChip[] {
  return BY_DATASET[dataset] ?? BY_DATASET.all
}

/** @deprecated use starterChipsForDataset */
export const PAY_STARTER_CHIPS = BY_DATASET.all