/**
 * Campus Ambassador application, matching the live /campus-ambassador form
 * (club/site/campus-ambassador/index.html) and POSTing to the same endpoint
 * with kind: 'campus-ambassador'.
 */
export default {
  meta: { title: 'Campus Ambassador | Venture Built' },
  hero: {
    eyebrow: 'Applications Open',
    title: 'Bring Venture Built to your campus',
    subtitle:
      "We're starting at Obafemi Awolowo University, and the fastest way to the next campus is one person on the ground who wants it there. That could be you.",
  },
  beforeYouApply: {
    heading: 'What a Campus Ambassador does',
    body: [
      "You're our first person on your campus: introducing Venture Built to students, running the first meetups, and finding the early builders who'll form your campus's Club.",
      'Answers in your own words. We review every application within a week.',
    ],
  },
  submitLabel: 'Submit Application',
  errors: {},
  sections: [
    {
      title: 'Apply',
      fields: [
        { id: 'fullName', label: 'Name', type: 'text', required: true },
        { id: 'email', label: 'Email (one you actively check)', type: 'email', required: true },
        { id: 'phone', label: 'Phone Number', type: 'tel', placeholder: '+234...', required: true },
        { id: 'university', label: 'University', type: 'text', placeholder: 'e.g. University of Lagos', required: true },
        { id: 'department', label: 'Department', type: 'text', required: true },
        {
          id: 'level', label: 'Level', type: 'select', required: true, placeholder: 'Select your level',
          options: ['100L', '200L', '300L', '400L', '500L', 'Masters', 'PhD'],
        },
        { id: 'whyYou', label: 'Why do you want to be the Campus Ambassador for your school?', type: 'textarea', required: true },
        { id: 'growthPlan', label: 'How would you introduce Venture Built and start building a community there?', type: 'textarea', required: true },
        {
          id: 'howHeard', label: 'Where did you hear about this?', type: 'select', required: true, placeholder: 'Select one',
          options: [
            { value: 'whatsapp_community', label: 'Our WhatsApp Community' },
            { value: 'linkedin', label: 'LinkedIn' },
            { value: 'instagram', label: 'Instagram' },
            { value: 'x', label: 'X (Twitter)' },
            { value: 'friend', label: 'A friend or referral' },
            { value: 'other', label: 'Other' },
          ],
        },
        { id: 'linkedin', label: 'LinkedIn', tag: 'optional', type: 'text', placeholder: 'https://linkedin.com/in/...', required: false },
        { id: 'referredBy', label: 'Referred by', tag: 'optional', type: 'text', required: false },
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
