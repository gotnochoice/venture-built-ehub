export type Price = 'Free' | 'Free tier' | 'Paid' | 'Student deal'
export interface Tool { name: string; category: string; price: Price; line: string; deal?: string; href: string }

export const tools: Tool[] = [
  { name: 'Airtable', category: 'Data', price: 'Free tier', line: 'Spreadsheet-database for tracking interviews, users and pipelines.', href: 'https://airtable.com' },
  { name: 'Bubble', category: 'No-code', price: 'Free tier', line: 'Build a working web app without writing code.', href: 'https://bubble.io' },
  { name: 'Buffer', category: 'Marketing', price: 'Free tier', line: 'Schedule social posts across channels.', href: 'https://buffer.com' },
  { name: 'Calendly', category: 'Productivity', price: 'Free tier', line: 'Let interviewees book themselves into your calendar.', href: 'https://calendly.com' },
  { name: 'Canva', category: 'Design', price: 'Free tier', line: 'Decks, social graphics and one-pagers fast.', deal: 'Canva for Education is free with a school email.', href: 'https://canva.com' },
  { name: 'CapCut', category: 'Design', price: 'Free', line: 'Edit demo videos and short clips on your phone.', href: 'https://capcut.com' },
  { name: 'Gemini', category: 'AI', price: 'Free tier', line: 'Research, drafting and summarising.', href: 'https://gemini.google.com' },
  { name: 'GitHub', category: 'Dev', price: 'Student deal', line: 'Code hosting and collaboration.', deal: 'Student Developer Pack bundles free tools and credits.', href: 'https://education.github.com/pack' },
  { name: 'Glide', category: 'No-code', price: 'Free tier', line: 'Turn a spreadsheet into a mobile app.', href: 'https://glideapps.com' },
  { name: 'Google Analytics', category: 'Data', price: 'Free', line: 'See who visits your site and what they do.', href: 'https://analytics.google.com' },
  { name: 'JetBrains', category: 'Dev', price: 'Paid', line: 'Professional IDEs for most languages.', deal: 'Free for students with a school email.', href: 'https://jetbrains.com/student' },
  { name: 'Linear', category: 'Productivity', price: 'Free tier', line: 'Plan and track what your team ships each week.', href: 'https://linear.app' },
]
