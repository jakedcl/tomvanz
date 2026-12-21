/** Category + search keywords for nonprofit snapshot rows. */

export function nonprofitCategory(name) {
  const n = String(name ?? '').toLowerCase()
  if (/museum|smithsonian|metropolitan museum|modern art/.test(n)) return 'Museum'
  if (/university|college|institute of technology|berkeley|princeton|yale|harvard|stanford|mit\b|school of/.test(n)) {
    return 'University'
  }
  if (/hospital|clinic|health system|medical center|mayo|langone|sloan|cedars|mount sinai|kaiser/.test(n)) {
    return 'Hospital'
  }
  if (/\bfoundation\b/.test(n) && !/hospital/.test(n)) return 'Foundation'
  if (
    /red cross|salvation army|feeding america|habitat|goodwill|united way|charity|ywca|ymca|boys.+girls|st\.? jude|make-a-wish|aspca|humane society|world wildlife|nature conservancy|doctors without|medecins sans|rescue committee|care usa|samaritan|bowery mission|covenant house|city harvest|food bank|tunnel to towers|wounded warrior|disabled american veterans|uso\b|gary sinise|charity: water|kiva|give directly|operation smile|ronald mcdonald|march of dimes|special olympics|big brothers|aclu|planned parenthood|sierra club|environmental defense|save the children|catholic relief|direct relief|compassion international|world vision|food for the poor|autism speaks|cystic fibrosis|leukemia.+lymphoma|alzheimer|american cancer|american heart|american lung|american diabetes|shriners|susan g\.? komen|lutheran services|jewish federation|bowery|robin hood|wikimedia|khan academy|npr\b|pbs\b/.test(
      n,
    )
  ) {
    return 'Charity'
  }
  return 'Nonprofit'
}

const CATEGORY_SEARCH = {
  Charity: ['charity', 'charities', 'nonprofit', 'nonprofits', 'humanitarian', 'relief'],
  University: ['university', 'college', 'education', 'nonprofit'],
  Hospital: ['hospital', 'health', 'medical', 'nonprofit'],
  Museum: ['museum', 'arts', 'nonprofit'],
  Foundation: ['foundation', 'nonprofit', 'philanthropy'],
  Nonprofit: ['nonprofit', 'nonprofits', 'charity', 'charities'],
}

export function nonprofitSearchKeywords(name, category) {
  const base = CATEGORY_SEARCH[category] ?? CATEGORY_SEARCH.Nonprofit
  return [...new Set([...base, category.toLowerCase(), '990', 'irs'])]
}

export function formatNonprofitRevenueLabel(rev) {
  const n = Number(rev)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B revenue`
  if (n >= 1_000_000) return `$${Math.round(n / 1_000_000)}M revenue`
  if (n >= 1000) return `$${Math.round(n / 1000)}k revenue`
  return `$${Math.round(n)} revenue`
}