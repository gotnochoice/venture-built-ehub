/**
 * Creatives application - short, no-CV form, POSTing to the same endpoint
 * as the other short forms with kind: 'creative'.
 */
export default {
  meta: { title: 'Creatives | Venture Built' },
  hero: {
    eyebrow: 'Open Call',
    title: 'Make the stuff that shows Venture Built',
    subtitle:
      "We're always looking for videographers, designers and photographers to shoot events, cut reels and build the visuals that carry our brand. Show us what you make.",
  },
  beforeYouApply: {
    heading: 'What we need',
    body: [
      "Event coverage, social content, graphics and motion work for Venture Built and the Club. It's project-based, not a full-time role.",
      'We review every application within a week.',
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
        {
          id: 'creativeTypes', label: 'What type of creative are you?', tag: 'required', type: 'checkbox-group', required: true,
          options: [
            { value: 'videography', label: 'Videographer' },
            { value: 'graphic_design', label: 'Graphic Designer' },
            { value: 'motion_design', label: 'Motion Designer' },
            { value: 'photography', label: 'Photographer' },
            { value: 'other', label: 'Other' },
          ],
          other: { id: 'creativeTypesOther', placeholder: 'What else?' },
        },
        {
          id: 'portfolioUrl', label: 'Link to a portfolio or sample of your work', type: 'text', required: true,
          placeholder: 'https://...', helper: 'Drive, Behance, Instagram, YouTube - anywhere we can see your work.',
        },
      ],
    },
  ],
}
