-- Problems to Solve v2: problems live in the database, members can say they're
-- interested, and projects can point at the problem they're tackling.
-- Needs projects_v1.sql first. Safe to re-run. The hub keeps working before this
-- runs (Problems to Solve shows the original built-in list, read-only).

BEGIN;

-- chapter_id NULL = open to every chapter; otherwise that chapter only.
CREATE TABLE IF NOT EXISTS problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  sector VARCHAR(30) NOT NULL DEFAULT 'other',
  description TEXT,
  affected VARCHAR(300),
  organisation VARCHAR(120),            -- who raised it (a business, NGO, ...), optional
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  posted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_problems_chapter ON problems (chapter_id, archived);

-- A row = "I'm interested in working on this". Members can remove it any time.
CREATE TABLE IF NOT EXISTS problem_interests (
  problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (problem_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_problem_interests_user ON problem_interests (user_id);

-- A project can say which problem it is tackling.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS problem_id UUID REFERENCES problems(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_projects_problem ON projects (problem_id);

-- The original seven researched problems, open to everyone.
INSERT INTO problems (title, sector, description, affected, organisation)
SELECT v.title, v.sector, v.description, v.affected, 'Venture Built research'
FROM (VALUES
  ($q$Financial Exclusion Still Locks Out a Quarter of Adults$q$, $q$fintech$q$, $q$26% of Nigerians remain formally financially excluded as of 2023, though inclusion rose from 56% to 64% since 2020 (EFInA Access to Finance Survey, 2023). Exclusion is worst in the Northeast (38%) and Northwest (47%); low or irregular income is now the top barrier, cited by 49% of the excluded, up from 31% in 2020.$q$, $q$Rural and northern Nigerians, informal workers with inconsistent income$q$),
  ($q$MSMEs Can't Get Credit$q$, $q$fintech$q$, $q$Only about 4% of Nigerian MSMEs have access to credit, despite MSMEs making up roughly 84–88% of the national workforce (NBS/PwC MSME surveys, exact figure contested between sources).$q$, $q$Micro and small business owners, the bulk of Nigeria's working population$q$),
  ($q$Post-Harvest Losses Erase Farmer Income$q$, $q$agriculture$q$, $q$Post-harvest losses in Nigeria range from 15% to over 40% depending on crop (NAERLS/UNIZIK study, 2022–2024), with yam losses in Benue State around 40% and overall annual monetary losses estimated at ₦3.5–5 trillion (ActionAid/OTACCWA). SWOFON, a farmer advocacy group, says this wipes out roughly half of smallholder income.$q$, $q$Smallholder farmers, especially maize, cassava, tomato, and yam growers$q$),
  ($q$Rural Healthcare Access Lags Far Behind Urban$q$, $q$healthcare$q$, $q$National doctor-to-patient ratios are disputed (estimates range from 1:2,753 to 1:10,000 depending on source), but rural-specific reporting is clearer: some southern states have one doctor per 30,000 patients, and northern states as bad as 1:45,000 (NMA president, cited in news reports). Patients in some rural areas travel 30+ km to reach care.$q$, $q$Rural communities, especially in the north$q$),
  ($q$Nigeria Has One of the World's Largest Out-of-School Populations$q$, $q$education$q$, $q$UNICEF's 2024 figure puts out-of-school children at 18.3 million nationally (10.2M primary-age, 8.1M secondary-age). One in four Nigerian children is out of school per UNICEF's 2024 MICS-based statement. Three northern states (Kano, Katsina, Jigawa) hold 16% of the primary-age total alone.$q$, $q$Children nationally, disproportionately concentrated in the north$q$),
  ($q$Last-Mile Delivery Runs on an Unverified, Informal Network$q$, $q$logistics$q$, $q$Nigeria ranks 88th of ~139 countries on the World Bank's 2023 Logistics Performance Index (behind South Africa at 19th, Egypt at 57th). A study in Ogun State found parcels routinely moved through informal transport operators without driver or agent verification, straining a system that handles ~120 million e-commerce orders yearly with no verified failed-delivery-rate data available.$q$, $q$E-commerce buyers and sellers, informal transport workers$q$),
  ($q$Grid Power Is Unreliable Even Where It Reaches$q$, $q$energy$q$, $q$National electricity access is 61.2% (World Bank WDI, 2023), leaving Nigeria with the highest number of people without grid access of any country (~85–86 million). The national grid collapsed at least 12 times in 2024 alone, and the World Bank estimates unreliable power costs Nigeria ~2% of GDP.$q$, $q$Households and businesses nationwide, urban and rural alike$q$)
) AS v(title, sector, description, affected)
WHERE NOT EXISTS (SELECT 1 FROM problems p WHERE p.chapter_id IS NULL AND p.title = v.title);

COMMIT;
