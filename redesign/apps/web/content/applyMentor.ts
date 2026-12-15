// Source: https://www.venturebuiltclub.com/apply-mentor (fetched 2026-12-04)
// Text copied verbatim from the live page and its inline form script.
// The page reads ?path=student|operator from the URL (linked from /partners) and maps it to a mentor path.

const applyMentor = {
  meta: {
    title: 'Apply to Mentor | Venture Built Club',
    description:
      "Join Venture Built's mentor network. Share what you've learned with the next generation of African founders.",
  },

  hero: {
    eyebrow: 'Mentor Network',
    title: 'Apply to Mentor',
    subtitle: "Share what you've learned with the next generation of African founders.",
  },

  /** Step indicator labels */
  steps: [
    { number: '01', label: 'About You' },
    { number: '02', label: 'Mentorship' },
  ],

  intro: {
    heading: "We're glad to have you here. Thank you for choosing to be a Venture Built mentor.",
    body: [
      "There's no fixed time commitment. A single conversation, a masterclass, ongoing check-ins, whatever you're able to give. Tell us how you'd like to help, and we'll match you with what fits.",
      'We sincerely appreciate you.',
    ],
  },

  /** ?path= query param values and the mentor path they map to */
  pathParam: {
    student: 'Started Building in School',
    operator: 'Built Outside the Classroom',
  },

  sections: [
    {
      number: '01',
      title: 'About You',
      fields: [
        { id: 'fullName', label: 'Name', type: 'text', required: true },
        { id: 'email', label: 'Email', type: 'email', required: true },
        {
          id: 'phone',
          label: 'Phone Number',
          optionalTag: 'optional',
          type: 'tel',
          placeholder: '+234...',
          required: false,
        },
        {
          id: 'currentRole',
          label: 'Current Role / Company',
          type: 'text',
          placeholder: 'e.g. Founder at..., Investor at...',
          required: true,
        },
        {
          id: 'linkedin',
          label: 'LinkedIn Profile',
          optionalTag: 'optional',
          type: 'url',
          placeholder: 'https://linkedin.com/in/yourname',
          required: false,
        },
      ],
    },
    {
      number: '02',
      title: 'Mentorship',
      fields: [
        {
          id: 'builtOrBacked',
          label: "1. Tell us about something you've built or backed, we'd love to hear about it.",
          type: 'textarea',
          required: true,
          helper: 'Recommended 50–200 words',
        },
        {
          id: 'helpGrid',
          label: '2. How would you like to help?',
          type: 'checkbox-group',
          // At least one option (or "Other") is required, enforced by the script
          required: true,
          options: [
            { value: 'Teach a masterclass', label: 'Teach a masterclass', note: '(1hr or 1hr 30 mins)' },
            { value: 'Pitch feedback', label: 'Pitch feedback' },
            { value: '1:1 mentorship', label: '1:1 mentorship' },
            {
              value: 'Demo Day judging',
              label: 'Demo Day judging',
              note: '(in person in Ife, 2nd week of February)',
            },
            {
              value: 'Record a short video for us',
              label: 'Record a short video for us',
              note: '(about 1 minute, on why starting early matters, or what our mission means to you)',
            },
          ],
          other: { id: 'helpOther', placeholder: 'Other (optional)' },
        },
        {
          id: 'availability',
          label: '3. How much time can you realistically give?',
          optionalTag: 'optional',
          type: 'text',
          placeholder: 'e.g. an hour a month, one masterclass a term',
          required: false,
        },
        {
          id: 'somethingElse',
          label: "4. Is there anything else you'd love to do for the club? We're more than open to it.",
          optionalTag: 'optional',
          type: 'textarea',
          required: false,
        },
        {
          id: 'sponsorInterest',
          label: 'Would you also like to be a sponsor at the club?',
          type: 'radio',
          required: false,
          description:
            'Beyond mentoring, some of our mentors also choose to support Venture Built as sponsors or partners, funding masterclasses, Demo Days, and the flagship event.',
          options: [
            { value: 'Yes', label: "Yes, I'd love to" },
            { value: 'Maybe later', label: 'Maybe later' },
            { value: 'No', label: 'Not right now' },
          ],
          footnote:
            'No amount is too small, every bit of support helps us build more for the next generation of founders.',
        },
      ],
    },
  ],

  submitLabel: 'Submit Application',
  progressLabels: { submitting: 'Submitting...' },
  errors: {
    noHelpSelected: 'Please select at least one way you would like to help.',
    generic: 'Something went wrong. Please try again.',
    network: 'Could not reach the server. Please try again.',
  },
  success: {
    heading: 'Application received',
    body: "Thanks for stepping up to mentor. We'll reach out once we're ready to match you with founders.",
  },
} as const

export default applyMentor
