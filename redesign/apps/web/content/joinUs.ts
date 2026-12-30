// Source: https://www.venturebuiltclub.com/join-us (fetched 2026-12-04)
// Text copied verbatim from the live page, in page order.
// `homepagePathways` at the bottom is copied from https://www.venturebuiltclub.com/ (pathways section),
// included because it summarises the same three pathways with different copy.
// Note: /community redirects to a WhatsApp group invite link.

export interface Fact {
  label: string
  value: string
}

export interface Card {
  title: string
  body: string
}

export interface Step {
  number: string
  title: string
  body: string
}

const joinUs = {
  meta: {
    title: 'Join Us | Venture Built',
    description:
      'Three ways into Venture Built: Community, Club, and Cohort. Find the one that fits where you are.',
  },

  hero: {
    title: 'Join Us',
    subtitle:
      "Venture Built has three ways in: Community, Club, and Cohort. Each one gives you a different level of access, built for where you are right now. Pick one below to see exactly what's inside and how to join.",
    note: 'Free for all. No fees, no equity taken.',
    jumpLinks: [
      { label: 'Community', href: '#community' },
      { label: 'Club', href: '#club' },
      { label: 'Cohort', href: '#cohort' },
    ],
  },

  community: {
    id: 'community',
    eyebrow: '01 · Community',
    heading: 'Community',
    intro:
      'For people at idea stage or already building, anywhere in Africa. Peers, feedback, co-builders, and founder-to-founder introductions.',
    facts: [
      { label: 'Who', value: 'Founders across Africa' },
      { label: 'Length', value: 'All year' },
      { label: 'Location', value: 'No campus required' },
    ] as Fact[],
    tabs: [
      { id: 'inside', label: "What's Inside" },
      { id: 'join', label: 'How to Join' },
    ],
    whatsInside: [
      {
        title: 'WhatsApp Network',
        body: "One group, founders across the continent. Ask a question in the morning and get an honest answer from someone who's actually building, not theorizing. Daily intros, deal flow, and real feedback on what you're working on.",
      },
      {
        title: 'Free Hub Learning',
        body: "Self-paced lessons open to everyone, no gatekeeping. Problem Validation, Solution Validation, MVP Building, and Fundraising Basics, written and taught by people who've actually done it.",
      },
      {
        title: 'Find Your People',
        body: 'Looking for a co-founder, a technical partner, or just someone building something similar? Share your progress here and get matched with people building in your lane.',
      },
    ] as Card[],
    // Community "How to Join" items are un-numbered cards on the site
    howToJoin: [
      {
        title: 'No Application',
        body: "No form, no waiting. Click the link below and you're in, open to anyone building anywhere in Africa.",
      },
      {
        title: 'No Cost, Ever',
        body: "We don't charge for Community access and never will. It's the easiest way to find out if Venture Built is for you.",
      },
      {
        title: 'Grow Into More',
        body: 'Community is also where OAU students test the waters before applying to the Club or Cohort.',
      },
    ] as Card[],
    // Straight to the invite: the /community rewrite lands back on this very page, which is why the button went nowhere.
    cta: { label: 'Join the Community on WhatsApp', href: 'https://chat.whatsapp.com/BmixBvnCCSBAoOxffSxVVS?mode=gi_t' },
  },

  club: {
    id: 'club',
    eyebrow: '02 · Club',
    heading: 'Club',
    intro:
      'A year-round home to learn how ventures are built, explore problems, find collaborators, and find your way into the Cohort. No idea or product required.',
    facts: [
      { label: 'Who', value: 'Any OAU student' },
      { label: 'Length', value: 'All year' },
      { label: 'How In', value: 'Short application, reviewed in a week' },
    ] as Fact[],
    tabs: [
      { id: 'inside', label: "What's Inside" },
      { id: 'join', label: 'How to Join' },
    ],
    whatsInside: [
      {
        title: 'Monthly Builds',
        body: "Hands-on sessions every month, on campus. You'll test problems, sketch solutions, and build rough prototypes alongside other students, even before you have an idea of your own.",
      },
      {
        title: 'Full Hub Access',
        body: 'The same learning, tools, and resources the Cohort gets, no idea or product required to unlock it. You get in the door first, and figure the rest out as you go.',
      },
      {
        title: 'Path to the Cohort',
        body: 'Active Club members get priority consideration when Cohort applications open, a real on-ramp into the selective 12-week program, not a separate world.',
      },
    ] as Card[],
    howToJoin: [
      { number: '1', title: 'Application', body: 'Three questions. No CV, no deck, no finished idea needed.' },
      { number: '2', title: 'Review', body: 'No interview. We review every application within a week.' },
      { number: '3', title: "You're In", body: 'Welcome to the Club. Full hub access, year-round.' },
    ] as Step[],
    cta: { label: 'Apply to the Club', href: '/apply' },
  },

  cohort: {
    id: 'cohort',
    eyebrow: '03 · Cohort',
    heading: 'Cohort',
    intro:
      'The selective, hands-on programme for students already building. Teams build, learn from practitioners, and pitch at our grand event.',
    facts: [
      { label: 'Who', value: 'Selected OAU builders' },
      { label: 'Length', value: '12 weeks, once a semester' },
      { label: 'How In', value: 'Application, then two interviews' },
    ] as Fact[],
    tabs: [
      { id: 'structure', label: 'Structure' },
      { id: 'timeline', label: 'Timeline' },
      { id: 'join', label: 'How to Join' },
    ],
    structure: [
      { title: 'Masterclasses', body: 'Weekly, in person plus guest webinars from founders and operators.' },
      { title: 'Build', body: 'Ship real products. Talk to users. Iterate fast.' },
      { title: 'Community', body: 'Build alongside ambitious peers. Learn from each other.' },
      { title: 'Demo Day', body: 'Pitch to founders, investors, and operators.' },
    ] as Card[],
    timeline: [
      { title: 'Foundations', body: 'Find your idea and co-builders, validate version one.' },
      { title: 'Business', body: 'Size your market, land first customers, nail unit economics.' },
      { title: 'Funding & Pitch', body: 'Raise the right way, sharpen your pitch, Grand Pitch.' },
    ] as Card[],
    howToJoin: [
      {
        number: '1',
        title: 'Application',
        body: "We're only looking for the best. Come with a team or alone, just bring real conviction.",
      },
      {
        number: '2',
        title: 'Interview',
        body: "We're listening for conviction you can defend, not a rehearsed pitch.",
      },
      {
        number: '3',
        title: "You're In",
        body: 'Access to eHub, your cohort group, and a briefing on week one.',
      },
    ] as Step[],
    cta: { label: 'Apply to the Cohort', href: '/apply' },
  },

  // From the homepage (https://www.venturebuiltclub.com/), section#pathways.
  // The homepage HTML ships its Club/Cohort buttons disabled ("Applications opening soon");
  // site-config.js (cohort.applicationsOpen: true, club.access: "apply", club.applicationsOpen: true)
  // switches them on at runtime with the labels below.
  homepagePathways: {
    eyebrow: 'Pathways',
    heading: ['Three pathways.', 'One ecosystem.'],
    intro: 'Start where you are. You can join any pathway first. None is a required step for another.',
    cards: [
      {
        number: '01',
        name: 'Community',
        tagline: 'learn and connect',
        audience: 'Open to students anywhere',
        description: 'An open online community for students interested in building.',
        bullets: [
          'Self-paced learning in the Venture Built Hub',
          'A WhatsApp community with founders and student builders',
          'Hear about events, opportunities and programmes first',
        ],
        cta: { label: 'Join the Community →', href: '/community' },
      },
      {
        number: '02',
        name: 'Club',
        tagline: 'explore and collaborate',
        audience: 'On campus · Obafemi Awolowo University',
        description: 'A hands-on campus group for students exploring venture building. No idea needed.',
        bullets: [
          'Practical classes and learning sessions',
          'Take on challenges and real problems',
          'Present your work at the Club showcase',
        ],
        cta: { label: 'Apply to the Club', href: '/apply', closedLabel: 'Applications opening soon' },
      },
      {
        number: '03',
        name: 'Cohort',
        tagline: 'build and test',
        audience: 'Flagship programme · Obafemi Awolowo University · selective',
        description: 'A 12-week in-person programme for students ready to take an idea further.',
        bullets: [
          'Learn directly from founders, operators and investors',
          'Test your problem and solution with real users',
          'Mentorship throughout, and a Cohort demo day at the end',
        ],
        cta: { label: 'Apply for the Cohort →', href: '/apply', closedLabel: 'Applications opening soon' },
      },
    ],
    footnote:
      "Didn't get into the Club or Cohort this time? The Community stays open, and you can apply again when applications reopen.",
    tagline: 'Free to join. No fees. No equity.',
  },
} as const

export default joinUs
