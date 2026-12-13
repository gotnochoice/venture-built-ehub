// Source: https://www.venturebuiltclub.com/join-team (fetched 2026-12-04)
// `applicationForm` is copied from https://www.venturebuiltclub.com/apply-team (the page the
// "Apply to the Team" CTAs link to), including the role-specific questions swapped in by its script.
// Note: the homepage "Now hiring" banner says two roles are open (Head of Growth, Community Builder Head),
// while /join-team and /apply-team list three (adds Head of Hub). The join-team meta description also
// says "Two leadership roles are open now." Copied as-is below.

export interface Role {
  number: string
  title: string
  description: string
}

const joinTeam = {
  meta: {
    title: 'Join the Team | Venture Built',
    description:
      "Venture Built is run by students, for students. We're looking for the people who'll help build it. Two leadership roles are open now.",
  },

  hero: {
    eyebrow: 'Leadership',
    title: 'Join the Team',
    subtitle: [
      "Venture Built is built by students, for students. We're looking for exceptional people who want to help build the community, shape the experience, and make Venture Built something worth being part of.",
      'If you want to build with us, we want to hear from you.',
    ],
    ctas: [
      { label: 'Apply to the Team', href: '/apply-team' },
      { label: 'See Open Roles', href: '#roles' },
    ],
  },

  // section#who-we-are
  whoWereLookingFor: {
    id: 'who-we-are',
    heading: "Who We're Looking For",
    body: [
      "We're looking for students who have already shown that they can take initiative, lead and make things happen.",
      'Former EXCO members, student leaders, community builders, organisers, and people genuinely drawn to startups, venture capital and the work of building something from the ground up.',
      "You don't need startup experience. You don't need to have worked in VC.",
      "You've led something before. Now help build what comes next.",
    ],
  },

  // section#roles
  openRoles: {
    id: 'roles',
    eyebrow: 'Open Roles',
    heading: 'Three leadership roles, open now.',
    roles: [
      {
        number: '01',
        title: 'Head of Growth',
        description:
          'We need someone to grow us. You\'ll own the applicant pipeline, our socials, and how people hear about Venture Built in the first place: brand, content, and the wider community\'s reach. That includes getting people to show up for what\'s coming, starting with the Venture Built Summit 2027, our biggest event yet. If you think in terms of reach and momentum, this is your role.',
      },
      {
        number: '02',
        title: 'Community Builder Head',
        description:
          "Owns the community end to end: growing it, getting students using the Hub, and keeping WhatsApp active and connected, including the co-building space where members find teammates. If you're the person who's always bringing people together and keeping them engaged, this is your role.",
      },
      {
        number: '03',
        title: 'Head of Hub',
        description:
          "Owns eHub end to end: the backend, the frontend, and the roadmap. You'll also find and manage the volunteers who help build it, turning a one-person project into a real engineering team. If you'd rather be shipping and reviewing code than anything else, this is your role.",
      },
    ] as Role[],
  },

  // Closing CTA section (how to apply)
  howToApply: {
    heading: 'Ready to help run Venture Built?',
    body: "Three leadership roles are open right now. Tell us what you've led before, and why one of these is yours.",
    cta: { label: 'Apply to the Team →', href: '/apply-team' },
  },

  // Homepage (https://www.venturebuiltclub.com/) hiring banner linking to /join-team
  homepageHiringBanner: {
    badge: 'Now hiring',
    text: 'Two student leadership roles are open: Head of Growth and Community Builder Head.',
    linkLabel: 'See open roles →',
    href: '/join-team',
  },

  // From https://www.venturebuiltclub.com/apply-team
  applicationForm: {
    meta: { path: '/apply-team' },
    eyebrow: 'Leadership Roles Open',
    title: 'Apply to the Team',
    subtitle:
      "We're looking for the people who'll help run Venture Built, not people applying to build a startup through the cohort.",
    steps: ['About You', 'Role', 'Leadership', 'CV'],
    beforeYouApply: {
      heading: 'Before you apply',
      body: [
        "This is for former exco members, student leaders with a real track record, people genuinely pulled toward the startup or VC world, not just curious about it. You don't need startup experience. You need to have led something before, and want to build something bigger now.",
        'Only three roles are open right now: Head of Growth, Community Builder Head, and Head of Hub. Tell us honestly which one fits you and why.',
        "Applying for Head of Growth or Community Builder Head? We'll ask for real numbers from things you've grown before. Applying for Head of Hub? We'll ask about the technical systems you've built or maintained.",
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
          {
            id: 'referredBy',
            label: 'Were you referred to this role by someone?',
            hint: 'optional, if yes, who?',
            type: 'text',
            placeholder: 'Name of the person who referred you',
            required: false,
          },
          {
            id: 'linkedin',
            label: 'LinkedIn Profile',
            hint: 'optional',
            type: 'url',
            placeholder: 'https://linkedin.com/in/yourname',
            required: false,
          },
        ],
      },
      {
        number: '02',
        title: 'Which Role?',
        helper: "Pick the one role you're applying for.",
        fields: [
          {
            id: 'role',
            type: 'radio',
            required: true,
            options: [
              {
                value: 'Head of Growth',
                label: 'Head of Growth',
                description:
                  'Growing Venture Built: pipeline, socials, brand, and filling our biggest events, including the Summit.',
              },
              {
                value: 'Community Builder Head',
                label: 'Community Builder Head',
                description: 'Growing the community, getting students into the Hub, and keeping WhatsApp active.',
              },
              {
                value: 'Head of Hub',
                label: 'Head of Hub',
                description: 'Own eHub end-to-end: backend, frontend, and the volunteers who help build it.',
              },
            ],
          },
        ],
      },
      {
        number: '03',
        title: 'Leadership',
        // Question text changes depending on the selected role. `default` is shown before a role is picked.
        questionsByRole: {
          default: {
            q1: '1. What have you led before? Tell us about a group, project, or team you were responsible for, and what your role actually was.',
            q1Hint: 'Recommended 100–300 words',
            q2: '2. Why this role specifically? What about how you work fits what it needs?',
            q2Hint: 'Recommended 100–300 words',
            q3: '3. If you got this role, what would you actually do in your first month?',
            q3Hint: 'Recommended 100–300 words',
            q4: '4. Anything else we should know?',
            q4OptionalTag: 'optional',
            q4Required: false,
          },
          'Head of Growth': {
            q1: '1. Tell us about something you have grown or promoted: an audience, a community, an event or a brand. What was it, how big did it get, how many people did you bring in personally, over what period, and how did you measure it?',
            q1Hint: 'Real numbers help. Recommended 100–300 words',
            q2: '2. Why this role specifically? What about how you work fits what it needs?',
            q2Hint: 'Recommended 100–300 words',
            q3: '3. How would you grow Venture Built: the number of students who apply, follow us and join? What would you do in your first month?',
            q3Hint: 'Recommended 100–300 words',
            q4: '4. The Venture Built Summit 2027 is our biggest event coming up. How would you get students and the wider ecosystem to show up and take part?',
            q4Required: true,
          },
          'Community Builder Head': {
            q1: '1. Tell us about a community you have built or grown. Which platform, how big did it get, how many people did you personally add, over what period, and how did you measure it?',
            q1Hint: 'Real numbers help. Recommended 100–300 words',
            q2: '2. Why this role specifically? What about how you work fits what it needs?',
            q2Hint: 'Recommended 100–300 words',
            q3: '3. How would you grow usage of the Venture Built Hub? What would you do in your first month?',
            q3Hint: 'Recommended 100–300 words',
            q4: '4. How would you keep a student WhatsApp community active and engaged? Give an example of something that worked for you.',
            q4Required: true,
          },
          'Head of Hub': {
            q1: '1. Tell us about a technical project or system you have built or maintained: what was it, what did you build (frontend, backend, or both), how many users or team members relied on it, over what period, and what tools or stack did you use?',
            q1Hint: 'Real details help. Recommended 100–300 words',
            q2: '2. Why this role specifically? What about how you work fits what it needs?',
            q2Hint: 'Recommended 100–300 words',
            q3: '3. How would you improve and maintain the Venture Built Hub (eHub)? What would you do in your first month?',
            q3Hint: 'Recommended 100–300 words',
            q4: '4. This role also means finding and managing the volunteers who help build the Hub. How would you recruit, onboard, and keep technical volunteers engaged and contributing?',
            q4Required: true,
          },
        },
      },
      {
        number: '04',
        title: 'CV',
        fields: [
          {
            id: 'cvFile',
            type: 'file',
            accept: 'application/pdf',
            label: 'CV',
            text: 'click to upload (PDF only)',
            tag: 'required',
            required: true,
          },
        ],
      },
    ],
    submitLabel: 'Submit Application',
    progressLabels: { uploading: 'Uploading CV...', submitting: 'Submitting...' },
    errors: {
      noCv: 'Please upload your CV.',
      noRole: "Please select which role you're applying for.",
      notPdf: 'Only PDF files are accepted.',
      tooLarge: 'File is too large. Please keep it under 4MB.',
      uploadFailed: 'Upload failed',
      generic: 'Something went wrong. Please try again.',
      network: 'Could not reach the server. Please try again.',
    },
    fileStatus: { uploading: 'Uploading...', uploaded: 'Uploaded' },
    success: {
      heading: 'Application received',
      body: "Thanks for applying to the team. We review every application carefully. You'll hear from us soon.",
    },
  },
} as const

export default joinTeam
