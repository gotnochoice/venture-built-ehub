// Source: https://www.venturebuiltclub.com/apply (fetched 2026-12-04)
// Text copied verbatim from the live page and its inline form script.
// This is the Cohort application (CTAs labelled "Apply to the Cohort" link here), although the page
// heading reads "Apply to Venture Built Club". The live site also has /apply/club; the redesign sends it to /apply.
// Note: the step indicator labels ("Questions", "Availability") differ slightly from the section
// headings inside the form ("Application Questions", "Availability & Commitment"); both are kept.

const apply = {
  meta: {
    title: 'Apply | Venture Built Club',
  },

  hero: {
    eyebrow: 'Cohort Applications Open',
    title: 'Apply to Venture Built Club',
    subtitle: "No polished pitch deck required. We're looking for real conviction, not perfect answers.",
    deadlineNote: 'Application deadline: 1st November 2026.',
  },

  /** Step indicator labels */
  steps: [
    { number: '01', label: 'About You' },
    { number: '02', label: 'Questions' },
    { number: '03', label: 'What You Bring' },
    { number: '04', label: 'Availability' },
  ],

  beforeYouApply: {
    heading: 'Before you apply',
    body: [
      "Venture Built only accepts the top 1% of applicants. We're not looking for generic answers, and we can tell when a response was written by AI instead of by you. Put real thought into every question, it's the difference between getting in and getting overlooked.",
      "As a member, you'll be learning directly from top OAU alumni founders who've gone on to raise thousands to millions of dollars for their startups. This club is for the best, so give us your best.",
    ],
  },

  sections: [
    {
      number: '01',
      title: 'About You',
      fields: [
        { id: 'fullName', label: 'Name', type: 'text', required: true },
        { id: 'email', label: 'Email', type: 'email', required: true },
        { id: 'phone', label: 'Phone Number', type: 'tel', placeholder: '+234...', required: true },
        { id: 'department', label: 'Department', type: 'text', required: true },
        {
          id: 'level',
          label: 'Level',
          type: 'select',
          required: true,
          placeholder: 'Select your level',
          options: ['100L', '200L', '300L', '400L', '500L', 'Masters', 'PhD'],
        },
      ],
    },
    {
      number: '02',
      title: 'Application Questions',
      fields: [
        {
          id: 'whoAreYou',
          label: "1. Who are you, and what do you bring that isn't obvious from your CV?",
          type: 'textarea',
          required: true,
          helper: 'Recommended 100–300 words · Give a real example, not a summary.',
        },
        {
          id: 'whatBuilding',
          label:
            "2. What are you building, or want to build? Tell us what it does, who it's for, and why you're the one to build it.",
          type: 'textarea',
          required: true,
          helper: "Recommended 100–300 words · Be specific: what it does, who it's for.",
        },
        {
          id: 'startupPull',
          label:
            "3. What do you want to learn here, and what's pulled you toward building or the startup world?",
          type: 'textarea',
          required: true,
          helper: "Recommended 100–300 words · Answer this one too, even if you're already building.",
        },
        {
          id: 'persistentProblem',
          label:
            "4. Tell us about one specific problem you can't stop thinking about: what it is, who it affects, and why it's stuck with you.",
          type: 'textarea',
          required: true,
          helper: 'Recommended 100–300 words · One specific problem, not a list.',
        },
        {
          id: 'whatIsVentureBuilt',
          label:
            "5. Name one thing about Venture Built's program that actually excites you, and what you're hoping to walk away with.",
          type: 'textarea',
          required: true,
          helper: 'Recommended 100–300 words · Tell us something specific you found on the site.',
        },
        {
          id: 'uploads',
          label: '6. Share your CV or portfolio, and a pitch deck if you have one.',
          type: 'file-group',
          files: [
            {
              id: 'cvFile',
              accept: 'application/pdf',
              label: 'CV / Portfolio',
              text: 'click to upload (PDF only)',
              tag: 'required',
              required: true,
            },
            {
              id: 'deckFile',
              accept: 'application/pdf',
              label: 'Pitch Deck',
              text: 'click to upload (PDF only)',
              tag: 'optional',
              required: false,
            },
          ],
        },
      ],
    },
    {
      number: '03',
      title: 'What You Bring',
      helper: 'Every member is expected to give back to the club, not just receive from it.',
      fields: [
        {
          id: 'clubSkillsGrid',
          label: 'Skills you can contribute to the club',
          type: 'checkbox-group',
          required: false,
          options: [
            'Social media management',
            'Web design',
            'Graphic design',
            'Content writing / copywriting',
            'Community management',
            'Event hosting / planning',
            'Video editing',
            'Photography',
            'Public speaking / hosting sessions',
            'Partnerships & sponsorship outreach',
            'Finance / bookkeeping',
            'Logistics & operations',
          ],
          other: { id: 'clubSkillsOther', placeholder: 'Other (please specify)' },
        },
        {
          id: 'builderSkillsGrid',
          label: 'Your builder skills',
          type: 'checkbox-group',
          required: false,
          options: [
            'Software development',
            'Product design / UI-UX',
            'Data analysis',
            'Sales / business development',
            'Marketing & growth',
            'Finance / accounting',
            'Legal / regulatory',
            'Engineering',
            'Research',
            'Operations / supply chain',
            'Fundraising / pitching',
          ],
          other: { id: 'builderSkillsOther', placeholder: 'Other (please specify)' },
        },
        {
          id: 'roleFit',
          label: 'Which role best fits you?',
          type: 'select',
          required: false,
          placeholder: 'Select a role',
          options: ['CEO', 'CPO', 'CFO', 'COO', 'CTO', 'Other'],
          /** Shown only when "Other" is selected */
          otherField: { id: 'roleFitOther', label: 'Please specify', type: 'text' },
        },
        { id: 'roleFitReason', label: 'Why this role?', type: 'textarea', required: true },
      ],
    },
    {
      number: '04',
      title: 'Availability & Commitment',
      fields: [
        {
          id: 'meetingDays',
          label: 'What day works best for you for our weekly meeting?',
          type: 'day-chips',
          // At least one day required, enforced by the script
          required: true,
          options: [
            { label: 'Mon', value: 'Monday' },
            { label: 'Tue', value: 'Tuesday' },
            { label: 'Wed', value: 'Wednesday' },
            { label: 'Thu', value: 'Thursday' },
            { label: 'Fri', value: 'Friday' },
            { label: 'Sat', value: 'Saturday' },
            { label: 'Sun', value: 'Sunday' },
          ],
        },
        {
          id: 'meetingTime',
          label: 'What time works best?',
          type: 'text',
          placeholder: 'e.g. 5:00 PM',
          required: true,
        },
        {
          id: 'commitHours',
          label: 'Can you commit to weekly sessions, in person for masterclasses and online for webinars?',
          type: 'radio',
          required: true,
          options: [
            { label: 'Yes', value: 'yes' },
            { label: 'No', value: 'no' },
          ],
        },
        {
          id: 'comfortPitch',
          label: 'Are you comfortable participating in pitches and similar events?',
          type: 'radio',
          required: true,
          options: [
            { label: 'Yes', value: 'yes' },
            { label: 'No', value: 'no' },
          ],
        },
        {
          id: 'followedSocials',
          label: 'Follow Venture Built on social media',
          tag: 'required',
          type: 'checkbox',
          required: true,
          links: [
            { label: 'X (Twitter)', href: 'https://x.com/thevbclub?s=11' },
            { label: 'Instagram', href: 'https://www.instagram.com/venturebuiltclub/' },
            { label: 'LinkedIn', href: 'https://www.linkedin.com/company/venturebuiltclub' },
          ],
          checkboxLabel: "I've followed Venture Built on social media",
        },
      ],
    },
  ],

  submitLabel: 'Submit Application',
  progressLabels: { uploading: 'Uploading files...', submitting: 'Submitting...' },
  fileStatus: {
    uploading: 'Uploading...',
    uploaded: 'Uploaded',
    /** `${filename}` is inserted before this text once a file is picked */
    selectedSuffix: 'selected, click to change',
  },
  errors: {
    noCv: 'Please upload your CV or portfolio.',
    noMeetingDay: 'Please select at least one day that works for the weekly meeting.',
    notFollowed: "Please confirm you've followed Venture Built on social media.",
    notPdf: 'Only PDF files are accepted.',
    tooLarge: 'File is too large. Please keep it under 4MB.',
    uploadFailed: 'Upload failed',
    generic: 'Something went wrong. Please try again.',
    network: 'Could not reach the server. Please try again.',
  },
  success: {
    heading: 'Application received',
    body: "Thanks for applying. We review every application carefully. You'll hear from us soon.",
    cta: { label: 'Join our Community on WhatsApp', href: '/community' },
  },
} as const

export default apply
