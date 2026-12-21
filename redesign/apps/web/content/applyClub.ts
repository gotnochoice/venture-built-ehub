/**
 * The short Join-the-Club application, matching the live /apply/club form
 * (club/site/apply-club/index.html) and POSTing to the same endpoint with kind: 'club'.
 */
export default {
  meta: { title: 'Join the Club | Venture Built Club' },
  hero: {
    eyebrow: 'Open all year',
    title: 'Join the Club',
    subtitle: "The Club is year-round and open to everyone. Tell us where you are and we'll take it from there.",
  },
  beforeYouApply: {
    heading: 'Before you apply',
    body: ['25 words minimum on each open question, and answers in your own words. The Club reviews every application by hand.'],
  },
  submitLabel: 'Submit Application',
  errors: {},
  sections: [
    {
      title: 'Join',
      fields: [
        { id: 'fullName', label: 'Name', type: 'text', required: true },
        { id: 'email', label: 'Email (one you actively check)', type: 'email', required: true },
        { id: 'phone', label: 'Phone Number', type: 'tel', placeholder: '+234...', required: true },
        { id: 'department', label: 'Department', type: 'text', required: true },
        {
          id: 'level', label: 'Level', type: 'select', required: true, placeholder: 'Select your level',
          options: ['100L', '200L', '300L', '400L', '500L', 'Masters', 'PhD'],
        },
        {
          id: 'groupFit', label: 'Which of these fits you best?', type: 'select', required: true, placeholder: 'Select one',
          options: [
            { value: 'builder', label: 'I have a product or idea (even from a hackathon) and need to monetize, fundraise or scale it' },
            { value: 'problem_spotter', label: "I've noticed a problem and don't know how to go about solving it" },
            { value: 'business_owner', label: 'I already run a business and want to think beyond it' },
            { value: 'technical', label: 'I can build, and want a real problem to build on' },
            { value: 'curious', label: "I'm curious about how startups and venture capital work" },
          ],
        },
        {
          id: 'focus', label: 'What problem do you care about, or what are you building?', type: 'textarea', required: true,
          helper: '25 words minimum',
        },
        {
          id: 'why', label: 'Why do you want to be here?', type: 'textarea', required: true,
          helper: '25 words minimum',
        },
        {
          id: 'followedSocials', label: 'Follow Venture Built on social media', tag: 'required', type: 'checkbox', required: true,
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
}
