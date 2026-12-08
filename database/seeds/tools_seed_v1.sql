-- Starter list of 46 build tools for the Build tools page. Run database/migrations/tools_v1.sql first.
-- Safe to run again: a tool that is already on the page (same name) is skipped, so nothing is doubled
-- and nothing you edited is overwritten. It adds them to the first chapter, which is where new sign-ups go.
-- Student deals are only marked where the offer could be confirmed: GitHub, JetBrains, Figma and Notion.
-- Prices and offers change, so glance at each tool's own page now and then. Edit or hide any of them in
-- Admin > Run the cohort > Build tools.

INSERT INTO tools (chapter_id, name, category, price, summary, price_note, student_deal, link, status)
SELECT c.id, v.name, v.category, v.price, v.summary, v.price_note, v.student_deal, v.link, 'published'
FROM (SELECT id FROM chapters ORDER BY created_at ASC LIMIT 1) c
CROSS JOIN (VALUES
  ('Figma', 'design', 'freemium', 'Design app screens, websites and clickable prototypes in the browser, together with your team.', 'Free for verified students through Figma for Education', TRUE, 'https://www.figma.com/'),
  ('Canva', 'design', 'freemium', 'Make logos, social posts, posters and pitch decks from templates. No design skills needed.', 'The free plan covers most things you need', FALSE, 'https://www.canva.com/'),
  ('Excalidraw', 'design', 'free', 'Sketch quick diagrams, user flows and wireframes that look hand drawn. Opens in the browser, no account needed.', NULL, FALSE, 'https://excalidraw.com/'),
  ('Coolors', 'design', 'freemium', 'Generate colour palettes for your brand or app in seconds.', NULL, FALSE, 'https://coolors.co/'),
  ('Unsplash', 'design', 'free', 'Free, good-looking photos you can use on your website, deck or posts.', NULL, FALSE, 'https://unsplash.com/'),
  ('CapCut', 'design', 'freemium', 'Edit short videos and reels on your phone or laptop, with captions and templates.', NULL, FALSE, 'https://www.capcut.com/'),
  ('Framer', 'no_code', 'freemium', 'Design and publish a good-looking website without writing code.', 'Free plan to start, paid to use your own domain', FALSE, 'https://www.framer.com/'),
  ('Webflow', 'no_code', 'freemium', 'Build custom websites visually, with more control than most website builders.', NULL, FALSE, 'https://webflow.com/'),
  ('Bubble', 'no_code', 'freemium', 'Build a working web app, with logins and a database, without writing code.', NULL, FALSE, 'https://bubble.io/'),
  ('Glide', 'no_code', 'freemium', 'Turn a spreadsheet into a simple mobile app in an afternoon.', NULL, FALSE, 'https://www.glideapps.com/'),
  ('Softr', 'no_code', 'freemium', 'Build client portals and simple apps on top of Airtable or Google Sheets.', NULL, FALSE, 'https://www.softr.io/'),
  ('Airtable', 'no_code', 'freemium', 'A spreadsheet that works like a database. Good for tracking customers, orders and projects.', NULL, FALSE, 'https://airtable.com/'),
  ('Zapier', 'no_code', 'freemium', 'Connect your apps so things happen on their own, like a form answer adding a row and sending an email.', NULL, FALSE, 'https://zapier.com/'),
  ('Tally', 'no_code', 'freemium', 'Make forms and surveys fast. Good for sign-ups, feedback and waiting lists.', NULL, FALSE, 'https://tally.so/'),
  ('GitHub', 'code', 'freemium', 'Store your code, work with teammates and track every change. Home to most open source projects.', 'Free for verified students through the GitHub Student Developer Pack', TRUE, 'https://github.com/'),
  ('Visual Studio Code', 'code', 'free', 'A free, fast code editor that works for almost any programming language.', NULL, FALSE, 'https://code.visualstudio.com/'),
  ('Replit', 'code', 'freemium', 'Write, run and share code from your browser, with nothing to install.', NULL, FALSE, 'https://replit.com/'),
  ('JetBrains IDEs', 'code', 'paid', 'Professional code editors such as PyCharm and WebStorm, with strong help for finding mistakes.', 'Free for students with a school email (educational use only)', TRUE, 'https://www.jetbrains.com/'),
  ('Postman', 'code', 'freemium', 'Test and explore APIs without writing a whole program first.', NULL, FALSE, 'https://www.postman.com/'),
  ('Cursor', 'ai', 'freemium', 'An AI code editor that can write, explain and fix code with you.', NULL, FALSE, 'https://cursor.com/'),
  ('Lovable', 'ai', 'freemium', 'Describe an app in plain words and get a working first version to react to.', NULL, FALSE, 'https://lovable.dev/'),
  ('Supabase', 'data', 'freemium', 'A ready-made database, logins and file storage for your app. A good first backend.', 'Free plan is enough to build and launch a first version', FALSE, 'https://supabase.com/'),
  ('Firebase', 'data', 'freemium', 'Google''s backend for apps: database, logins and hosting, with a free starter plan.', NULL, FALSE, 'https://firebase.google.com/'),
  ('ChatGPT', 'ai', 'freemium', 'Ask questions, draft text, brainstorm ideas and get help with code.', NULL, FALSE, 'https://chatgpt.com/'),
  ('Claude', 'ai', 'freemium', 'An AI assistant for writing, research, coding and working through problems step by step.', NULL, FALSE, 'https://claude.ai/'),
  ('Gemini', 'ai', 'freemium', 'Google''s AI assistant, handy for research, writing and summaries.', NULL, FALSE, 'https://gemini.google.com/'),
  ('Perplexity', 'ai', 'freemium', 'An AI search tool that answers with sources, good for quick research.', NULL, FALSE, 'https://www.perplexity.ai/'),
  ('NotebookLM', 'ai', 'freemium', 'Upload your notes and documents, then ask questions or get summaries and study guides from them.', NULL, FALSE, 'https://notebooklm.google.com/'),
  ('Vercel', 'hosting', 'freemium', 'Put a website or web app online in minutes and update it every time you push code.', 'Free hobby plan for personal projects', FALSE, 'https://vercel.com/'),
  ('Netlify', 'hosting', 'freemium', 'Host websites with a free plan and simple drag-and-drop or Git-based publishing.', NULL, FALSE, 'https://www.netlify.com/'),
  ('Cloudflare', 'hosting', 'freemium', 'Domains, faster websites and security, with a useful free plan.', NULL, FALSE, 'https://www.cloudflare.com/'),
  ('Render', 'hosting', 'freemium', 'Host web apps, APIs and databases without managing servers yourself.', NULL, FALSE, 'https://render.com/'),
  ('Namecheap', 'hosting', 'paid', 'Buy a domain name for your project, such as yourstartup.com.', 'You pay for the domain each year', FALSE, 'https://www.namecheap.com/'),
  ('Paystack', 'payments', 'freemium', 'Accept card and bank payments from customers in Nigeria and other African countries.', 'No monthly fee; you pay a small fee per sale', FALSE, 'https://paystack.com/'),
  ('Flutterwave', 'payments', 'freemium', 'Accept payments and send money across Africa, with a checkout you can add to your site.', 'No monthly fee; you pay a small fee per sale', FALSE, 'https://flutterwave.com/'),
  ('Mailchimp', 'marketing', 'freemium', 'Send email newsletters and keep a simple list of your customers.', NULL, FALSE, 'https://mailchimp.com/'),
  ('Buffer', 'marketing', 'freemium', 'Plan and schedule posts across your social accounts from one place.', NULL, FALSE, 'https://buffer.com/'),
  ('WhatsApp Business', 'marketing', 'free', 'A free business app on WhatsApp with a catalogue, quick replies and labels. Great for early customers.', NULL, FALSE, 'https://business.whatsapp.com/'),
  ('Google Analytics', 'data', 'free', 'See how many people visit your website and where they come from.', NULL, FALSE, 'https://analytics.google.com/'),
  ('PostHog', 'data', 'freemium', 'See what users do in your app: clicks, funnels and session recordings.', NULL, FALSE, 'https://posthog.com/'),
  ('Notion', 'productivity', 'freemium', 'Notes, docs, tasks and wikis in one place for you and your team.', 'Free Education plan for verified college and university students', TRUE, 'https://www.notion.com/'),
  ('Trello', 'productivity', 'freemium', 'Simple boards to see who is doing what and what is next.', NULL, FALSE, 'https://trello.com/'),
  ('Linear', 'productivity', 'freemium', 'Fast issue tracking for small software teams.', NULL, FALSE, 'https://linear.app/'),
  ('Miro', 'productivity', 'freemium', 'An online whiteboard for brainstorming, mapping customer journeys and running workshops.', NULL, FALSE, 'https://miro.com/'),
  ('Loom', 'productivity', 'freemium', 'Record your screen and voice to explain or demo something quickly.', NULL, FALSE, 'https://www.loom.com/'),
  ('Calendly', 'productivity', 'freemium', 'Let people book time with you without the back and forth.', NULL, FALSE, 'https://calendly.com/')
) AS v(name, category, price, summary, price_note, student_deal, link)
WHERE NOT EXISTS (SELECT 1 FROM tools t WHERE t.chapter_id = c.id AND lower(t.name) = lower(v.name));
