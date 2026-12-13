// Source: https://www.venturebuiltclub.com/location/oau (fetched 2026-12-04)
// Text copied verbatim from the live page, in page order.
// Note: /community redirects to a WhatsApp group invite link.

export interface NumberedCard {
  number: string
  title: string
  body: string
}

const oau = {
  meta: {
    title: 'Venture Built @ OAU',
    description:
      "Venture Built at Obafemi Awolowo University turns Great Ife's most driven builders into venture-ready founders. No funding required, no experience needed.",
  },

  hero: {
    eyebrow: "Great Ife's founding chapter",
    /** The site breaks the title after "Next" with a <br> */
    title: ["Where Great Ife's Next", 'Unicorn Founders Are Built'],
    subtitle:
      '12 weeks to build, backed by a community that pushes you further. No equity. No fees. We connect our best teams to the mentors and partners who can take it further.',
    ctas: [
      { label: 'Apply Now', href: '/apply' },
      { label: 'Join the Community', href: '/community' },
      // Rendered as a disabled button with title "Coming soon"
      { label: 'Join an Upcoming Event', href: null, disabled: true, disabledTitle: 'Coming soon' },
    ],
  },

  visionMission: {
    vision: {
      heading: 'Vision',
      body: 'To create a campus where every exceptional student innovator can build the next set of unicorns in Africa.',
    },
    mission: {
      heading: 'Mission',
      body: 'To adequately close the knowledge gap in building venture-backable startups, connecting and building an ecosystem that creates a robust platform for developing co-builders.',
    },
  },

  // section#who-we-are
  whoWeAre: {
    id: 'who-we-are',
    heading: 'Who We Are',
    body: [
      'Venture Built is a club for ambitious students who want to build. Not just any company, but one with the potential to become venture-backable.',
      'We bring together students with the ambition to build the next generation of great African startups and give them the knowledge, environment and people to push their ideas further.',
      "Through our flagship 12-week cohort, you will learn what it takes to take an idea from the starting point to something real. You'll test problems, understand your users, build products, challenge your assumptions and learn how to think about your business from an investor's perspective.",
      "You'll build alongside ambitious students, learn from founders, operators and investors, and gain a deeper understanding of the ecosystem around building.",
      "It's intense. It's hands-on. And it's built around two things:",
      'Building. Understanding the venture ecosystem.',
    ],
  },

  // section#who-is-it-for
  whoIsItFor: {
    id: 'who-is-it-for',
    heading: 'Who Is It For?',
    body: [
      'Venture Built is for ambitious students who want to build something bigger than themselves.',
      'We are looking for exceptional builders from every discipline, from undergraduate to Master\'s level, who are curious, driven and ready to go all in.',
    ],
    /** One paragraph on the site, lines separated by <br>; last line has "with a team or on your own." in <strong> */
    possibilities: [
      'You might have an idea.',
      'You might have a problem you want to solve.',
      'You might have a product already.',
      'Or you might simply know you want to build.',
    ],
    applyNote: { lead: 'You can apply ', emphasis: 'with a team or on your own.' },
    closing: [
      "You don't need a finished startup. You don't need a co-founder. You don't need to have everything figured out. What matters is that you're willing to go all in, learn fast, test your thinking and do the work.",
      'You just need the ambition, the drive to go all in, and the hunger to learn.',
    ],
  },

  // section#program-structure
  programStructure: {
    id: 'program-structure',
    eyebrow: 'Program Structure',
    heading: '12 weeks. One intense building journey.',
    intro: 'Learn the fundamentals. Test your ideas. Build. Iterate. Pitch.',
    cards: [
      {
        number: '01',
        title: 'Masterclasses',
        body: 'Weekly sessions, a mix of in-person masterclasses from our team and live webinars with founders and operators who have done it.',
      },
      {
        number: '02',
        title: 'Build',
        body: 'Turn ideas into products. Talk to users. Test assumptions. Keep improving.',
      },
      {
        number: '03',
        title: 'Community',
        body: 'Build alongside ambitious students. Find people to build with. Learn from each other.',
      },
      {
        number: '04',
        title: 'Demo Day',
        body: "Bring it all together. Pitch what you've built to founders, investors, operators and ecosystem leaders.",
      },
    ] as NumberedCard[],
    footnote:
      "The goal isn't just to teach you how to build. It's to help you understand the ecosystem around building, including how investors think and how the venture world works.",
  },

  // section#program-timeline
  programTimeline: {
    id: 'program-timeline',
    eyebrow: 'Program Timeline',
    heading: 'Three phases, 12 weeks.',
    intro: "Here's how the cohort breaks down.",
    phases: [
      {
        number: '01',
        title: 'Foundations',
        body: 'Finding your idea and co-builders, breaking down the problem, and validating your first version. Includes a live session with a founder who has done exactly this.',
      },
      {
        number: '02',
        title: 'Business',
        body: 'Sizing your market, landing your first customers, and getting your business model and unit economics right. Includes a live look at how investors actually read a market.',
      },
      {
        number: '03',
        title: 'Funding and Pitch',
        body: 'Fundraising basics, the legal side of raising as a Nigerian founder, and sharpening your pitch, ending in the Grand Pitch in front of judges and investors.',
      },
    ] as NumberedCard[],
  },

  // section#join (tabbed process: Apply / Interview / You're In)
  process: {
    id: 'join',
    steps: [
      {
        tab: 'Apply',
        id: 'apply',
        heading: 'Application',
        body: [
          "We're only looking for the best. Tell us why you want to build, or what about the startup world pulls you in. Come with a team, or come alone, we don't need a finished startup, just real conviction.",
          'Put real thought into your answers, we can tell when a response wasn\'t written by you. Please include your CV so we can properly review your application.',
        ],
        caption: "Tell us what you're building, and why.",
      },
      {
        tab: 'Interview',
        id: 'interview',
        heading: 'Interview',
        body: [
          "If we think you have what it takes, we'll set up a call. We're listening for conviction you can defend, not a rehearsed pitch.",
        ],
        caption: 'A real conversation, not a rehearsed pitch.',
      },
      {
        tab: "You're In",
        id: 'in',
        heading: "You're In",
        body: [
          "Welcome to the cohort. You'll get access to eHub, get added to your cohort group, and be briefed on what the first two weeks look like before your first masterclass.",
        ],
        caption: 'Welcome to the cohort.',
      },
    ],
  },

  // section#community (WhatsApp block)
  community: {
    id: 'community',
    eyebrow: 'Community',
    heading: 'Not in the cohort? You can still be part of Venture Built.',
    body: [
      'Our community is open to ambitious students across schools who want to learn, connect and stay active in the startup ecosystem.',
      "Whether you're not ready to apply yet, didn't make the cohort, or simply want to meet other students building and exploring ideas, there's a place for you here.",
    ],
    // Rendered as a disabled button with title "Coming soon" on this page (no link)
    cta: {
      label: 'Join the Venture Built Community on WhatsApp',
      href: null,
      disabled: true,
      disabledTitle: 'Coming soon',
    },
  },
} as const

export default oau
