import secData from '@/data/john-pay/sec-pay-ratios.json'

export type SecPayRatioRecord = {
  employerId: string
  companyName: string
  filingYear: number
  filingDate: string
  filingUrl: string
  ceoPay: number
  medianEmployeePay: number
  ratioToOne: number
  source: string
}

export function secRatioForEmployer(employerId: string): SecPayRatioRecord | null {
  const ratios = (secData as {ratios: Record<string, SecPayRatioRecord>}).ratios
  return ratios[employerId] ?? null
}