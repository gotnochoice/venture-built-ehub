const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// Static, hand-curated list mirroring the marketing site's
// /problems-to-solve page (Venture-Built-Club repo). No DB table on
// purpose - see the same note in investors.js. Open to every role.
const PROBLEMS = [
  {
    title: 'Financial Exclusion Still Locks Out a Quarter of Adults',
    sector: 'fintech',
    description: '26% of Nigerians remain formally financially excluded as of 2023, though inclusion rose from 56% to 64% since 2020 (EFInA Access to Finance Survey, 2023). Exclusion is worst in the Northeast (38%) and Northwest (47%); low or irregular income is now the top barrier, cited by 49% of the excluded, up from 31% in 2020.',
    affected: 'Rural and northern Nigerians, informal workers with inconsistent income',
  },
  {
    title: "MSMEs Can't Get Credit",
    sector: 'fintech',
    description: 'Only about 4% of Nigerian MSMEs have access to credit, despite MSMEs making up roughly 84–88% of the national workforce (NBS/PwC MSME surveys, exact figure contested between sources).',
    affected: "Micro and small business owners, the bulk of Nigeria's working population",
  },
  {
    title: 'Post-Harvest Losses Erase Farmer Income',
    sector: 'agriculture',
    description: 'Post-harvest losses in Nigeria range from 15% to over 40% depending on crop (NAERLS/UNIZIK study, 2022–2024), with yam losses in Benue State around 40% and overall annual monetary losses estimated at ₦3.5–5 trillion (ActionAid/OTACCWA). SWOFON, a farmer advocacy group, says this wipes out roughly half of smallholder income.',
    affected: 'Smallholder farmers, especially maize, cassava, tomato, and yam growers',
  },
  {
    title: 'Rural Healthcare Access Lags Far Behind Urban',
    sector: 'healthcare',
    description: 'National doctor-to-patient ratios are disputed (estimates range from 1:2,753 to 1:10,000 depending on source), but rural-specific reporting is clearer: some southern states have one doctor per 30,000 patients, and northern states as bad as 1:45,000 (NMA president, cited in news reports). Patients in some rural areas travel 30+ km to reach care.',
    affected: 'Rural communities, especially in the north',
  },
  {
    title: "Nigeria Has One of the World's Largest Out-of-School Populations",
    sector: 'education',
    description: "UNICEF's 2024 figure puts out-of-school children at 18.3 million nationally (10.2M primary-age, 8.1M secondary-age). One in four Nigerian children is out of school per UNICEF's 2024 MICS-based statement. Three northern states (Kano, Katsina, Jigawa) hold 16% of the primary-age total alone.",
    affected: 'Children nationally, disproportionately concentrated in the north',
  },
  {
    title: 'Last-Mile Delivery Runs on an Unverified, Informal Network',
    sector: 'logistics',
    description: "Nigeria ranks 88th of ~139 countries on the World Bank's 2023 Logistics Performance Index (behind South Africa at 19th, Egypt at 57th). A study in Ogun State found parcels routinely moved through informal transport operators without driver or agent verification, straining a system that handles ~120 million e-commerce orders yearly with no verified failed-delivery-rate data available.",
    affected: 'E-commerce buyers and sellers, informal transport workers',
  },
  {
    title: 'Grid Power Is Unreliable Even Where It Reaches',
    sector: 'energy',
    description: 'National electricity access is 61.2% (World Bank WDI, 2023), leaving Nigeria with the highest number of people without grid access of any country (~85–86 million). The national grid collapsed at least 12 times in 2024 alone, and the World Bank estimates unreliable power costs Nigeria ~2% of GDP.',
    affected: 'Households and businesses nationwide, urban and rural alike',
  },
];

// GET /api/v1/problems - open to any logged-in member, any role/tier.
async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const user = requireAuth(req, res);
  if (!user) return;

  return respondSuccess(res, 200, { data: PROBLEMS });
}

module.exports = { handle };
