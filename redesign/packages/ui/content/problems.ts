// Source: https://www.venturebuiltclub.com/problems-to-solve (fetched 2026-12-04)
// Text copied verbatim from the live page. Card data generated from the page HTML.

export type ProblemSector = 'fintech' | 'agriculture' | 'healthcare' | 'education' | 'logistics' | 'energy'

export interface Problem {
  /** Value of data-sector, used by the sector filter */
  sector: ProblemSector
  /** Visible sector tag on the card */
  sectorLabel: string
  title: string
  /** Full stats/source paragraph */
  stats: string
  affected: string
  /** Value of data-search, used by the search box */
  searchKeywords: string
}

const problems = {
  meta: {
    title: 'Problems to Solve | Venture Built',
    description:
      'Real, sourced problems in Africa worth building a startup around, across fintech, agriculture, healthcare, education, logistics, and energy.',
  },
  hero: {
    eyebrow: 'Problems to Solve',
    title: 'Real Problems Worth Building Around',
    subtitle:
      'A researched, sourced list of specific problems across Africa, not vague platitudes. Pick one, go deep, and build something that actually matters.',
    ctas: [
      { label: 'Apply to Build', href: '/apply' },
      { label: 'Browse Problems', href: '#problems' },
    ],
  },
  search: {
    placeholder: "Search problems, sectors, or who's affected...",
  },
  filters: [
    { label: 'All Sectors', value: 'all' },
    { label: 'Fintech', value: 'fintech' },
    { label: 'Agriculture', value: 'agriculture' },
    { label: 'Healthcare', value: 'healthcare' },
    { label: 'Education', value: 'education' },
    { label: 'Logistics', value: 'logistics' },
    { label: 'Energy', value: 'energy' },
  ],
  /** Count label rendered as `${n} problems` (singular "problem" when 1); page initially shows "7 problems" */
  countLabel: { singular: 'problem', plural: 'problems' },
  cardLabels: { affected: 'Affected' },
  emptyState: 'No problems match that search or filter.',
  problems: [
    {
      sector: "fintech",
      sectorLabel: "Fintech",
      title: "Financial Exclusion Still Locks Out a Quarter of Adults",
      stats: "26% of Nigerians remain formally financially excluded as of 2023, though inclusion rose from 56% to 64% since 2020 (EFInA Access to Finance Survey, 2023). Exclusion is worst in the Northeast (38%) and Northwest (47%); low or irregular income is now the top barrier, cited by 49% of the excluded, up from 31% in 2020.",
      affected: "Rural and northern Nigerians, informal workers with inconsistent income",
      searchKeywords: "financial exclusion efina fintech banking",
    },
    {
      sector: "fintech",
      sectorLabel: "Fintech / MSME",
      title: "MSMEs Can't Get Credit",
      stats: "Only about 4% of Nigerian MSMEs have access to credit, despite MSMEs making up roughly 84–88% of the national workforce (NBS/PwC MSME surveys, exact figure contested between sources).",
      affected: "Micro and small business owners, the bulk of Nigeria's working population",
      searchKeywords: "msme credit access small business loans",
    },
    {
      sector: "agriculture",
      sectorLabel: "Agriculture",
      title: "Post-Harvest Losses Erase Farmer Income",
      stats: "Post-harvest losses in Nigeria range from 15% to over 40% depending on crop (NAERLS/UNIZIK study, 2022–2024), with yam losses in Benue State around 40% and overall annual monetary losses estimated at ₦3.5–5 trillion (ActionAid/OTACCWA). SWOFON, a farmer advocacy group, says this wipes out roughly half of smallholder income.",
      affected: "Smallholder farmers, especially maize, cassava, tomato, and yam growers",
      searchKeywords: "post-harvest losses farmers agtech yam maize cassava",
    },
    {
      sector: "healthcare",
      sectorLabel: "Healthcare",
      title: "Rural Healthcare Access Lags Far Behind Urban",
      stats: "National doctor-to-patient ratios are disputed (estimates range from 1:2,753 to 1:10,000 depending on source), but rural-specific reporting is clearer: some southern states have one doctor per 30,000 patients, and northern states as bad as 1:45,000 (NMA president, cited in news reports). Patients in some rural areas travel 30+ km to reach care.",
      affected: "Rural communities, especially in the north",
      searchKeywords: "rural healthcare access doctor shortage",
    },
    {
      sector: "education",
      sectorLabel: "Education",
      title: "Nigeria Has One of the World's Largest Out-of-School Populations",
      stats: "UNICEF's 2024 figure puts out-of-school children at 18.3 million nationally (10.2M primary-age, 8.1M secondary-age). One in four Nigerian children is out of school per UNICEF's 2024 MICS-based statement. Three northern states (Kano, Katsina, Jigawa) hold 16% of the primary-age total alone.",
      affected: "Children nationally, disproportionately concentrated in the north",
      searchKeywords: "out of school children education access unicef",
    },
    {
      sector: "logistics",
      sectorLabel: "Logistics",
      title: "Last-Mile Delivery Runs on an Unverified, Informal Network",
      stats: "Nigeria ranks 88th of ~139 countries on the World Bank's 2023 Logistics Performance Index (behind South Africa at 19th, Egypt at 57th). A study in Ogun State found parcels routinely moved through informal transport operators without driver or agent verification, straining a system that handles ~120 million e-commerce orders yearly with no verified failed-delivery-rate data available.",
      affected: "E-commerce buyers and sellers, informal transport workers",
      searchKeywords: "last mile delivery logistics informal transport e-commerce",
    },
    {
      sector: "energy",
      sectorLabel: "Energy",
      title: "Grid Power Is Unreliable Even Where It Reaches",
      stats: "National electricity access is 61.2% (World Bank WDI, 2023), leaving Nigeria with the highest number of people without grid access of any country (~85–86 million). The national grid collapsed at least 12 times in 2024 alone, and the World Bank estimates unreliable power costs Nigeria ~2% of GDP.",
      affected: "Households and businesses nationwide, urban and rural alike",
      searchKeywords: "grid power electricity access reliability",
    },
  ] as Problem[],
  disclaimer:
    'Each problem here is grounded in a cited, publicly available source as of research time. Figures change and sources sometimes disagree, verify before quoting these numbers elsewhere. This list is a starting point for thinking, not a complete picture of any sector.',
} as const

export default problems
