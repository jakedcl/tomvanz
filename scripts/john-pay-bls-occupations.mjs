/**
 * Diverse BLS OEWS occupation anchors for /john/pay wage ladders and search.
 * SOC codes use OEWS 6-digit groups (XX-XXXX), titles from BLS occupation names.
 */

/** @type {[soc: string, title: string][]} */
export const BLS_OCCUPATIONS = [
  // Technology & data
  ['15-1252', 'Software developers'],
  ['15-1253', 'Software quality assurance analysts and testers'],
  ['15-1254', 'Web developers and digital interface designers'],
  ['15-1211', 'Computer systems analysts'],
  ['15-1212', 'Information security analysts'],
  ['15-1244', 'Network and computer systems administrators'],
  ['15-2051', 'Data scientists'],
  ['15-2041', 'Statisticians'],
  ['15-1299', 'Computer occupations, all other'],
  ['15-1231', 'Computer network support specialists'],
  ['15-1232', 'Computer user support specialists'],

  // Management & business
  ['11-2021', 'Marketing managers'],
  ['11-1011', 'Chief executives'],
  ['11-1021', 'General and operations managers'],
  ['11-3021', 'Computer and information systems managers'],
  ['11-3031', 'Financial managers'],
  ['11-9111', 'Medical and health services managers'],
  ['13-1111', 'Management analysts'],
  ['13-1161', 'Market research analysts and marketing specialists'],
  ['13-2051', 'Financial and investment analysts'],
  ['13-2011', 'Accountants and auditors'],
  ['13-1082', 'Project management specialists'],
  ['13-1041', 'Compliance officers'],
  ['13-1071', 'Human resources specialists'],

  // Healthcare — physicians & surgeons
  ['29-1211', 'Anesthesiologists'],
  ['29-1212', 'Cardiologists'],
  ['29-1213', 'Dermatologists'],
  ['29-1215', 'Family medicine physicians'],
  ['29-1229', 'Physicians, all other'],
  ['29-1241', 'Emergency medicine physicians'],
  ['29-1242', 'Hospitalists'],
  ['29-1021', 'Dentists, general'],
  ['29-1022', 'Oral and maxillofacial surgeons'],
  ['29-1051', 'Pharmacists'],
  ['29-1071', 'Physician assistants'],
  ['29-1141', 'Registered nurses'],
  ['29-1151', 'Nurse anesthetists'],
  ['29-1171', 'Nurse practitioners'],
  ['29-2041', 'Emergency medical technicians'],
  ['29-2042', 'Paramedics'],
  ['29-2061', 'Licensed practical and licensed vocational nurses'],
  ['29-2012', 'Medical and clinical laboratory technologists'],
  ['31-1131', 'Nursing assistants'],
  ['31-9092', 'Medical assistants'],
  ['29-2034', 'Radiologic technologists and technicians'],
  ['29-1122', 'Occupational therapists'],
  ['29-1123', 'Physical therapists'],
  ['29-1126', 'Respiratory therapists'],
  ['29-1127', 'Speech-language pathologists'],
  ['21-1021', 'Child, family, and school social workers'],
  ['19-1041', 'Epidemiologists'],
  ['19-1042', 'Medical scientists, except epidemiologists'],
  ['31-9096', 'Veterinary assistants and laboratory animal caretakers'],

  // Aviation & maritime
  ['53-2012', 'Commercial pilots'],
  ['53-2011', 'Airline pilots, copilots, and flight engineers'],
  ['53-2021', 'Air traffic controllers'],
  ['53-2022', 'Airfield operations specialists'],
  ['53-5011', 'Sailors and marine oilers'],
  ['53-5021', 'Captains, mates, and pilots of water vessels'],
  ['53-3032', 'Heavy and tractor-trailer truck drivers'],
  ['53-3051', 'Bus drivers, school'],
  ['53-3052', 'Bus drivers, transit and intercity'],
  ['53-3041', 'Taxi drivers'],
  ['53-7064', 'Packers and packagers, hand'],

  // Trades & construction
  ['47-2111', 'Electricians'],
  ['47-2152', 'Plumbers, pipefitters, and steamfitters'],
  ['47-2211', 'Sheet metal workers'],
  ['47-2221', 'Structural iron and steel workers'],
  ['47-2031', 'Carpenters'],
  ['47-2061', 'Construction laborers'],
  ['47-2071', 'Operating engineers and other construction equipment operators'],
  ['47-2073', 'Earth drillers, except oil and gas'],
  ['47-2141', 'Painters, construction and maintenance'],
  ['47-2161', 'Plasterers and stucco masons'],
  ['47-2171', 'Reinforcing iron and rebar workers'],
  ['47-3012', 'Helpers--carpenters'],
  ['49-9021', 'Heating, air conditioning, and refrigeration mechanics and installers'],
  ['49-1011', 'First-line supervisors of mechanics, installers, and repairers'],
  ['49-3023', 'Automotive service technicians and mechanics'],
  ['49-9051', 'Electrical power-line installers and repairers'],
  ['49-9095', 'Manufactured building and mobile home installers'],

  // Utilities & energy
  ['51-8013', 'Power plant operators'],
  ['51-8021', 'Stationary engineers and boiler operators'],
  ['47-4071', 'Septic tank servicers and sewer pipe cleaners'],
  ['17-2081', 'Environmental engineers'],
  ['19-2041', 'Environmental scientists and specialists, including health'],
  ['19-5011', 'Occupational health and safety specialists'],

  // Manufacturing & industrial
  ['51-4121', 'Welders, cutters, solderers, and brazers'],
  ['51-4011', 'Computer-controlled machine tool operators, metal and plastic'],
  ['51-4031', 'Cutting, punching, and press machine setters, operators, and tenders, metal and plastic'],
  ['51-6092', 'Fabric and apparel patternmakers'],
  ['51-7031', 'Model makers, metal and plastic'],
  ['49-9041', 'Industrial machinery mechanics'],
  ['53-7062', 'Laborers and freight, stock, and material movers, hand'],

  // Law, education, public safety
  ['23-1011', 'Lawyers'],
  ['33-3051', 'Police and sheriff patrol officers'],
  ['33-2011', 'Firefighters'],
  ['33-3021', 'Detectives and criminal investigators'],
  ['33-9032', 'Security guards'],
  ['25-2021', 'Elementary school teachers, except special education'],
  ['25-2031', 'Secondary school teachers, except special education and career/technical education'],
  ['25-2059', 'Special education teachers, all other'],
  ['25-1194', 'Career/technical education teachers, postsecondary'],
  ['25-1123', 'English language and literature teachers, postsecondary'],
  ['25-1071', 'Health specialties teachers, postsecondary'],

  // Hospitality, retail, personal services
  ['35-1012', 'First-line supervisors of food preparation and serving workers'],
  ['35-2014', 'Cooks, restaurant'],
  ['35-3031', 'Waiters and waitresses'],
  ['35-9021', 'Dishwashers'],
  ['41-2031', 'Retail salespersons'],
  ['41-1011', 'First-line supervisors of retail sales workers'],
  ['41-4012', 'Sales representatives, wholesale and manufacturing, except technical and scientific products'],
  ['39-5011', 'Barbers'],
  ['39-5012', 'Hairdressers, hairstylists, and cosmetologists'],
  ['37-2011', 'Janitors and cleaners, except maids and housekeeping cleaners'],
  ['37-2012', 'Maids and housekeeping cleaners'],

  // Science & engineering
  ['17-2051', 'Civil engineers'],
  ['17-2071', 'Electrical engineers'],
  ['17-2072', 'Electronics engineers, except computer'],
  ['17-2112', 'Industrial engineers'],
  ['17-2141', 'Mechanical engineers'],
  ['17-3027', 'Mechanical engineering technologists and technicians'],
  ['19-2031', 'Chemists'],
  ['19-3031', 'Clinical and counseling psychologists'],
  ['19-4021', 'Biological technicians'],
  ['27-1024', 'Graphic designers'],
  ['27-3043', 'Writers and authors'],

  // Agriculture & natural resources
  ['45-2092', 'Farmworkers and laborers, crop, nursery, and greenhouse'],
  ['45-4011', 'Forest and conservation workers'],
  ['47-4011', 'Construction and building inspectors'],
  ['47-5022', 'Excavating and loading machine and dragline operators, surface mining'],

  // Military-adjacent / federal common (OEWS civilian)
  ['13-2054', 'Financial risk specialists'],
  ['15-1243', 'Database administrators and architects'],
  ['43-4051', 'Customer service representatives'],
  ['43-6014', 'Secretaries and administrative assistants, except legal, medical, and executive'],
  ['43-9022', 'Word processors and typists'],
  ['11-9199', 'Managers, all other'],
  ['55-3014', 'Artillery and missile crew members'],
]

export const MAX_BLS_SOC_CODES = 150

/** Deduped by 6-digit OCC code, preserving first title. */
export function uniqueOccupations() {
  const seen = new Set()
  const out = []
  for (const [soc, title] of BLS_OCCUPATIONS) {
    const six = soc.replace(/\D/g, '').slice(0, 6).padStart(6, '0')
    if (seen.has(six)) continue
    seen.add(six)
    out.push([soc, title])
  }
  return out
}

export const PRIORITY_SOCS = uniqueOccupations()