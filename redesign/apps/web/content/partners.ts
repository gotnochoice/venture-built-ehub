// Source: https://www.venturebuiltclub.com/partners (fetched 2026-12-04)
// Text copied verbatim from the live page, in page order.

export interface NumberedCard {
  number: string
  title: string
  body: string
}

export interface CheckboxOption {
  label: string
  value: string
}

const partners = {
  meta: {
    title: 'Partners & Mentors | Venture Built',
    description:
      'Venture Built mentors and partners are the builders, operators, and organizations who help Africa\'s next generation of founders get their footing.',
  },

  hero: {
    eyebrow: 'Partners & Mentors',
    title: "Help Build Africa's Next Founders",
    subtitle:
      'Venture Built works with the people and organizations willing to share what they know, open their networks, and give student founders a real footing. No equity, no fees, just people showing up for the next generation.',
    ctas: [
      { label: 'Become a Mentor', href: '#mentor-types' },
      { label: 'Become a Partner', href: '#connect' },
    ],
    /** Secondary in-page jump links shown under the CTAs */
    jumpLinks: [
      { label: 'Mentors', href: '#mentors' },
      { label: 'Partners', href: '#partners' },
    ],
  },

  // section#mentors
  mentors: {
    id: 'mentors',
    heading: 'Who Are Our Mentors',
    body: [
      'Venture Built mentors are exceptional leaders across industries, seasoned entrepreneurs, operators, specialized professionals, and investors, united by a genuine commitment to helping founders build with clarity, conviction, and speed.',
    ],
    /** Rendered in <strong> */
    emphasis:
      "Different backgrounds, one thing in common: they're genuinely invested in the founders they work with.",
  },

  // section#mentor-types
  mentorPaths: {
    id: 'mentor-types',
    paths: [
      {
        eyebrow: 'Path One',
        title: 'Started Building in School',
        body: "Founders and operators who began building while they were still students, some right here at Venture Built. They know what it's like to balance a venture with lectures, and can speak directly to the road from a dorm-room idea to something real.",
        cta: { label: 'Apply to Become a Mentor', href: '/apply-mentor?path=student' },
      },
      {
        eyebrow: 'Path Two',
        title: 'Built Outside the Classroom',
        body: 'Founders and operators who started building after school, in the wider industry. They bring the vantage point of what it takes to scale, raise, hire, and operate once the stakes get bigger.',
        cta: { label: 'Apply to Become a Mentor', href: '/apply-mentor?path=operator' },
      },
    ],
  },

  // section#how-you-help (ways mentors help)
  howYouHelp: {
    id: 'how-you-help',
    eyebrow: 'How You Help',
    heading: 'A Few Hours, However It Fits',
    intro:
      "A mentor is anyone with real experience willing to pass some of it on. There's no single way to do that.",
    items: [
      {
        number: '01',
        title: 'Lead a Webinar',
        body: 'One hour, once. Tell your story and take questions from our founders, online.',
      },
      {
        number: '02',
        title: 'Join as a Pitch Reviewer or Judge',
        body: 'A few hours across Demo Day and the Grand Pitch, giving founders real, honest feedback.',
      },
      {
        number: '03',
        title: 'Mentor',
        body: 'One-on-one conversations, as often as works for you. Flexible, ongoing.',
      },
    ] as NumberedCard[],
    footnote: 'Specific asks, like an hour on a Thursday evening, are sent once you sign up.',
  },

  // section#partners (partner types)
  partnersIntro: {
    id: 'partners',
    heading: 'Who Are Our Partners',
    body: [
      'Our partners are companies and organizations already close to the work, businesses that have built products, funds that have raised and deployed capital, and institutions that run the programs early founders rely on.',
      'Some teach, sending their people to share a piece of the startup journey firsthand, from idea validation to fundraising. Some open their networks, connecting ready teams to capital, customers, and opportunity. Some show up at Demo Day to see what our builders are putting together and back what they believe in.',
      "What unites them isn't size or sector, it's a willingness to invest a little time or resources in founders who are just getting started.",
    ],
  },

  // section#ways-to-get-involved (the 4 role cards)
  waysToGetInvolved: {
    id: 'ways-to-get-involved',
    eyebrow: 'Ways to Get Involved',
    heading: 'Find Your Role in the Ecosystem',
    intro:
      "Whether your organization can give an hour a month or wants to open real doors for ready teams, there's a place for you at Venture Built.",
    roles: [
      {
        number: '01',
        title: 'Lead a Webinar',
        body: 'Nominate someone from your team to lead a one-hour webinar. Topics like validating a first version, landing your first customers, how investors read a market, or what raising really involves.',
      },
      {
        number: '02',
        title: 'Join as a Pitch Reviewer or Judge',
        body: "A few hours across Demo Day and the Grand Pitch, giving founders real, honest feedback on what they're building.",
      },
      {
        number: '03',
        title: 'Provide Grants or Funding',
        body: "Venture Built doesn't take equity or fees itself, but if your organization funds or grants to early-stage African founders, we'll introduce you to teams once they're ready.",
      },
      {
        number: '04',
        title: 'Send Your Operators',
        body: 'Your team has people with real experience. Nominate them to lead a webinar or review pitches, whatever fits their time.',
      },
    ] as NumberedCard[],
  },

  // Unnamed section: partner logos placeholder
  partnerLogosPlaceholder:
    'Partner companies joining soon, this page will list them here once agreements are in place.',

  // section#connect
  partnerForm: {
    id: 'connect',
    eyebrow: 'Get Started',
    heading: 'Partner With Venture Built',
    intro:
      "Want your company to help build Africa's next generation of founders? Tell us a bit about your organization and how you'd like to help.",
    fields: [
      { id: 'firstName', label: 'First Name*', type: 'text', required: true },
      { id: 'lastName', label: 'Last Name*', type: 'text', required: true },
      { id: 'email', label: 'Email*', type: 'email', required: true },
      { id: 'organizationName', label: 'Organization Name*', type: 'text', required: true },
      { id: 'roleTitle', label: 'Role / Title*', type: 'text', required: true },
    ],
    helpGroup: {
      id: 'helpGrid',
      label: 'How Would You Like to Help?*',
      required: true,
      options: [
        { label: 'Lead a webinar', value: 'Lead a webinar' },
        { label: 'Join as a pitch reviewer or judge', value: 'Join as a pitch reviewer or judge' },
        { label: 'Provide grants or funding', value: 'Provide grants or funding' },
        { label: 'Send your operators', value: 'Send your operators' },
      ] as CheckboxOption[],
      other: { id: 'helpOther', placeholder: 'Other (optional)' },
    },
    needsGroup: {
      id: 'needsGrid',
      label: 'What Would You Like From Us?',
      optionalTag: 'optional',
      required: false,
      options: [
        { label: 'Access to our student talent pool', value: 'Access to our student talent pool' },
        {
          label: 'Brand visibility across our community and events',
          value: 'Brand visibility across our community and events',
        },
        { label: 'Early access to Demo Day teams', value: 'Early access to Demo Day teams' },
        { label: 'Co-branded content or case study', value: 'Co-branded content or case study' },
      ] as CheckboxOption[],
      other: { id: 'needsOther', placeholder: 'Other (optional)' },
    },
    consent: {
      communicationsNote:
        'By sharing your contact information you agree to receive updates, news, and event invitations from Venture Built.',
      communicationsCheckbox: {
        id: 'agreedToCommunications',
        label: 'I agree to receive communications from Venture Built.*',
        required: true,
      },
      dataStorageNote:
        'If you consent to Venture Built storing your personal data, please tick the checkbox below.',
      dataStorageCheckbox: {
        id: 'agreedToDataStorage',
        label: 'I agree to allow Venture Built to store and process my personal data.*',
        required: true,
      },
    },
    submitLabel: 'Submit',
    submittingLabel: 'Submitting...',
    errors: {
      noHelpSelected: 'Please select at least one way you would like to help.',
      generic: 'Something went wrong. Please try again.',
      network: 'Could not reach the server. Please try again.',
    },
    success: {
      heading: 'Thanks for reaching out',
      body: "We've got your details and will be in touch once we're ready to connect.",
    },
  },
} as const

export default partners
