// The onboarding checklist wording, copied from the current Hub so members answer the same questions.
// Keys match backend/ehub/cohortob.js, which checks every answer.
export const COMMIT_COHORT = [
  'I will attend every session at Opolo Hub. Attendance is compulsory.',
  'I will pitch for 3 minutes at every session.',
  'I will join all 12 classes: 7 masterclasses and 5 webinars with investors and founders.',
  'I agree to book my weekly 20-minute strategy session.',
  "I understand there is a cut-off at the end of week 4, and a leaderboard shows everyone's ranking.",
  'I understand the assignments are practical. For problem validation, for example, I must survey people physically or online.',
  'I will give back to the club as a volunteer.',
  'I have joined the cohort WhatsApp group.',
  'I agree that the club may show my photo and product details on the hub and at the summit.',
]
export const COMMIT_CLUB = [
  'I will finish every weekly lesson by its due date: watch the video, answer the questions and write my summary.',
  'I will write my answers and summaries in my own words. I understand copied or empty work is sent back.',
  'I understand a lesson handed in after its due date is marked late, and that my progress is visible to the team.',
  'I have joined the Club WhatsApp group.',
  'I agree that the club may show my photo and what I am building on the hub.',
]
export const Q_COHORT: [string, string][] = [
  ['q1', 'What do you expect to get from the 12 weeks?'],
  ['q2', 'What do you want to have achieved by the end of week 4, and by week 12?'],
  ['q3', 'Tell us more about what you will give back to the club as a volunteer: your skills, the hours per week and any resources you can offer.'],
  ['q4', 'Where are you with an idea right now? It is completely fine not to have one yet: tell us what you are curious about or what problems you notice around you.'],
  ['q5', 'When are you free each week for the masterclass and your strategy session? List any clashes, such as exams.'],
  ['q6', 'Can you commit to all 12 sessions?'],
  ['q7', "Are you aiming for one of the 10 places to exhibit at next year's summit? Why should you get one?"],
  ['q8', 'Is there anything else you want us to know? (Just "No" is fine.)'],
]
export const Q_CLUB: [string, string, boolean][] = [
  ['q2', "What do you want to have learned or achieved before next year's summit?", false],
  ['q4', "The 10 best Club members will get to pitch at next year's summit. Would you be excited to be one of them? Tell us why.", false],
  ['q3', 'What could stop you finishing the lessons on time, and how will you deal with it?', true],
  ['q8', 'Is there anything else you want us to know?', true],
]
type Opt = [string, string][]
export const CLUB_FIT: Opt = [['curious', 'Curious about startups and venture capital'], ['idea', 'I have an idea I want to test'], ['prototype', 'I am already building something'], ['team', 'I want to join a team and help build']]
export const COHORT_STAGE: Opt = [['idea', 'Idea'], ['prototype', 'Prototype'], ['live', 'Live with users']]
export const WHERE: Opt = [['curious', 'Just curious'], ['idea', 'Have an idea'], ['building', 'Already building']]
export const PITCH: Opt = [['yes', 'Yes'], ['maybe', 'Maybe'], ['not_yet', 'Not yet']]
export const SLOW: Opt = [['data', 'Data or wifi'], ['time', 'Time'], ['work', 'Work or school'], ['other', 'Other']]
export const STUDY: Opt = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['night', 'Late night']]
export const NET: Opt = [['yes', 'Yes'], ['sometimes', 'Sometimes'], ['no', 'Not really']]
export const GOALS: Opt = [['learn', 'Learn how startups work'], ['idea', 'Build and test my idea'], ['cofounder', 'Find a co-founder or team'], ['network', 'Meet founders and mentors'], ['pitch', 'Get ready to pitch'], ['jobs', 'Internships and jobs']]
export const HOURS: Opt = [['1-2', '1 to 2 hours'], ['3-5', '3 to 5 hours'], ['6-10', '6 to 10 hours'], ['10+', 'More than 10']]
export const HEARD: Opt = [['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['friend', 'A friend'], ['campus', 'On campus or an event'], ['linkedin', 'LinkedIn'], ['other', 'Somewhere else']]
export const TIMES: Opt = [['fri-3', 'Friday 3pm'], ['fri-4', 'Friday 4pm'], ['fri-5', 'Friday 5pm']]
export const VOL_SKILLS: Opt = [['design', 'Graphic design'], ['social', 'Social media'], ['video', 'Video & photography'], ['writing', 'Writing & content'], ['events', 'Events & logistics'], ['ushering', 'Registration & ushering'], ['speaking', 'MC & public speaking'], ['tech', 'Tech & web development'], ['research', 'Research'], ['partners', 'Partnerships & sponsors'], ['finance', 'Finance & budgeting'], ['outreach', 'Community & outreach']]
export const VOL_RES: Opt = [['venue', 'A venue or space'], ['equipment', 'Projector or equipment'], ['speakers', 'Speakers or guests'], ['sponsors', 'Sponsors or funding'], ['transport', 'Transport'], ['contacts', 'Useful contacts'], ['other', 'Something else']]
export const SOCIALS: [string, string, string][] = [['f_linkedin', 'LinkedIn', 'https://www.linkedin.com/company/venturebuiltclub'], ['f_instagram', 'Instagram', 'https://www.instagram.com/venturebuiltclub/'], ['f_x', 'X', 'https://x.com/thevbclub']]
export const WHATSAPP = { cohort: 'https://chat.whatsapp.com/GZBrJ0ER6kQ2WTbHUSkuni', club: 'https://chat.whatsapp.com/IdQwSrBuZwS52TVP84r94Z' }
export const PRODUCT_COHORT: [string, string, boolean, number][] = [
  ['product_name', 'A name for your idea', false, 100], ['one_liner', 'One line: what it is', false, 200], ['problem', 'The problem you are solving', true, 600],
  ['solution', 'Your solution', true, 600], ['target_market', 'Who it is for', true, 400], ['competitors', 'Who else solves this (optional)', true, 600],
  ['revenue_model', 'How it could make money (optional)', true, 400], ['traction', 'Any traction so far (optional)', true, 600], ['team', 'Your team (optional)', true, 600],
]
