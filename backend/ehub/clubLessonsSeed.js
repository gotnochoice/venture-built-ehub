// Starter Club lessons: one video per lesson, built from the library videos already on the hub, with questions drafted from
// what each talk is about. They are a first draft for the team to skim before the class opens: the multiple choice is marked
// by the hub, so a wrong "right answer" would mark a student wrong. Every lesson also has a written question and a summary.
//
// The class runs in 9 modules with 3 compulsory lessons each, starting from what a startup is. The order of LESSONS is the
// course order inside each module. Optional extras live in Learn more (the library).
//
// Fields: stage (the learning path stage), week (the module, 1 to 9), minutes (about how long the video is; students cannot hand in
// until roughly 70 percent of it has passed, so these are on the short side), q = multiple choice [text, [options], correctIndex].

// Why the right answer is right, shown to the student after they answer.
const WHY = {
 "Which of these is a common mistake when picking a startup idea?": "Starting from a solution you like and then looking for a problem is backwards. Great ideas start from a real problem.",
 "Which question helps you judge an idea?": "If you do not understand the problem deeply, you are unlikely to build the right thing. Being the right person for the problem matters.",
 "Why is a big or fast-growing market a good sign?": "In a large or fast-growing market even a small share can be a big business, so you have room to grow.",
 "Where do the best ideas often come from?": "Founders who know a problem well from their own life or work see details outsiders miss.",
 "According to the clip, what is the best way to get startup ideas?": "The clip's point is to notice real problems around you instead of forcing an idea.",
 "What goes wrong when you sit down to \"think of\" a startup idea?": "Ideas made up at a desk often sound plausible but solve a problem nobody really has.",
 "Which is the better starting point?": "A problem you have felt yourself is one you understand and can check with others who feel it too.",
 "What is a \"tarpit idea\"?": "A tarpit idea looks attractive, so many founders try it, but it hides a problem that keeps defeating them.",
 "Why do tarpit ideas trap so many founders?": "They look obvious and easy, so many people try, and the real obstacle only shows up later.",
 "What should you do if your idea might be a tarpit?": "Learn why earlier attempts failed. Only go on if you see something specific that they missed.",
 "What does the talk suggest you do to test an idea?": "A quick, cheap test with real people tells you far more than guessing or building for months.",
 "Why test an idea quickly?": "Fast tests stop you spending months on something nobody wants.",
 "Where should you look for ideas worth testing?": "Your own experience gives you problems you understand and can talk to others about.",
 "What does \"jobs to be done\" mean?": "People \"hire\" a product to get a job done. Understanding the job explains why they choose it.",
 "In the milkshake story, why were many people buying milkshakes in the morning?": "Commuters hired the milkshake to make a boring drive better and keep them full, which was a different job from \"a tasty dessert\".",
 "What do you learn by looking at the \"job\" instead of only the customer's age or income?": "The job shows the real reason behind the purchase, and so the real problem to solve.",
 "What should you ask users about?": "Facts about the past are reliable. What people say they might do in the future usually is not.",
 "What should you avoid in a user conversation?": "Pitching makes people polite instead of honest. Ask about their life and let them talk.",
 "How should you treat a compliment like \"that sounds great\"?": "Compliments are cheap and tell you little. Look for facts, time or money they have actually spent.",
 "Who should do most of the talking in an interview?": "You are there to learn, so the user should do most of the talking.",
 "Good positioning starts with understanding...": "Customers compare you with what they use today, so you must know those alternatives first.",
 "In this approach, \"unique attributes\" are...": "Unique attributes are the things only you have, and they are what make your value different.",
 "Who should you position your product for?": "Aim at the customers who care most about what makes you different. They are the easiest to win.",
 "What does Thiel argue great startups should do?": "Thiel argues for owning a small market you can dominate rather than fighting in a crowded one.",
 "What tends to happen to profits when many businesses compete head-on?": "Head-on competition pushes prices down, which competes the profits away.",
 "Where does he suggest a company should start?": "Start where you can dominate, then expand step by step into nearby markets.",
 "What is \"pretotyping\"?": "Pretotyping tests demand with a cheap fake version before you build the real thing.",
 "What is the main point of \"build the right it\" before \"build it right\"?": "There is no point in building something perfectly if it is not worth building.",
 "Which kind of evidence is stronger?": "Actions and payments are stronger evidence than opinions, because people risk something real.",
 "What should a first version (MVP) be?": "A first version should be as simple as possible while still testing your core idea with real users.",
 "Why get a first version out early?": "The sooner real users try it, the sooner you learn what to change.",
 "What should you leave out of an MVP?": "Leave out everything not needed to test your main assumption. You can add it later.",
 "How do most startups find their first customers?": "Early customers usually come one by one, by hand, from direct effort.",
 "Why ask for payment early?": "Payment proves real demand. Kind words do not.",
 "What kind of work does the talk recommend early on?": "Early on, do things that do not scale, like reaching out personally. It teaches you the most.",
 "What does TAM stand for?": "TAM is the total addressable market: everyone who could possibly buy.",
 "What is SAM?": "SAM, the serviceable market, is the part of the total market you can realistically serve.",
 "Which is a bottom-up estimate?": "Bottom-up means building the number from real pieces, such as customers you can reach times what each pays.",
 "Why do investors trust bottom-up numbers more?": "Because it is built from real quantities you can check, so it is more believable than a guess about a percentage of a huge market.",
 "What does the talk suggest about splitting equity between co-founders?": "A fair, generous split avoids resentment that can break a team later.",
 "What is vesting?": "With vesting you earn your equity over time instead of owning it all on day one.",
 "Why use vesting between co-founders?": "If someone leaves early, vesting stops them walking away with a large share they did not earn.",
 "What is a business model?": "A business model is how the company makes money from what it offers.",
 "Why does pricing matter early?": "What people will pay shows whether they truly value what you built.",
 "What should you do to learn the right price?": "Real buyers are the only reliable guide to price, so talk to them and test.",
 "How should you read an investor saying no?": "Most raises involve many rejections. A no does not prove the idea is bad.",
 "What is this talk mainly about?": "The talk is about the common myths of raising a first round and how it really works.",
 "What makes a startup different from most small businesses?": "A startup is built to grow fast and at large scale. Most small businesses aim to stay steady and serve a local market.",
 "Which is the best description of a startup in its early days?": "Early on, a startup is still searching for the right product, the right customers and a way to grow.",
 "Why do many startups raise money from investors?": "Fast growth usually costs money before it earns it, so startups raise investment to grow ahead of their profits.",
 "A local bakery and a fast-growing delivery app are both businesses. What usually makes the app a startup?": "The aim of very fast growth to a huge number of customers is what makes a company a startup.",
 "How is a small business usually funded, compared with a startup?": "Small businesses usually grow from savings, loans and profits; startups often raise investment to grow faster.",
 "Which statement is true?": "Neither is better: a small business and a startup aim for different kinds of growth.",
 "What is a sensible way for a student to begin?": "The best way to learn is to start small and build things on real problems while you have the time.",
 "Where do many student founders find a co-founder?": "People you already know and have worked with are the safest co-founders, because you know how they work.",
 "Why is school a good time to try building something?": "In school you have time to experiment, and an attempt that fails costs you relatively little.",
 "Why did the Palm Pilot founder carry a block of wood in his pocket?": "Pretending to use a wooden model showed him, cheaply, how he would really use the device and whether he wanted it.",
 "What does the Palm Pilot story show about testing ideas?": "A cheap pretend version can tell you whether an idea is worth building before you spend real money.",
 "How should you think about your first ten customers?": "The first customers are won one at a time, through personal effort.",
 "Why is work that does not scale worth it at this stage?": "Serving early customers by hand teaches you what they need and builds strong first relationships.",
 "What do most of the founders' stories have in common?": "Almost every founder found their first customers by hand, through direct effort.",
 "What is the lesson for a new founder?": "Early customers usually come from manual work: messaging, calling and meeting people.",
 "In the \"pricing thermometer\", where should your price sit?": "Your price should be above what it costs you and below the value the customer gets, so both sides win.",
 "What mistake do many startups make with pricing?": "Most startups charge too little, which leaves money on the table and hides whether people really value the product.",
 "What should a price mainly be based on?": "Price follows the value the customer gets, not only your costs.",
 "What are unit economics?": "Unit economics look at the money made and spent on one customer or one unit sold.",
 "Why do unit economics matter before you grow?": "If each customer loses you money, more customers mean bigger losses.",
 "Which pair is usually compared?": "The cost of winning a customer is compared with how much that customer brings in over time.",
 "Where do strong co-founders usually come from?": "People you have already worked or studied with are the best bet, because you know how they work.",
 "What is a good way to test a co-founder before you commit?": "Working on a real project together shows how you work as a team before anything is signed.",
 "What should you look for in a co-founder?": "A good co-founder brings skills you lack and is as committed as you are.",
 "Which of these often breaks founding teams?": "Teams break when hard topics like roles, equity and commitment are avoided until it is too late.",
 "When should co-founders agree on roles and equity?": "Agree early, while everyone is on good terms, before problems start.",
 "What should a pitch make clear first?": "Listeners need to know quickly what you do and what problem you solve, or they stop following.",
 "Why keep a pitch simple and clear?": "Investors hear many pitches, so yours has to be understood quickly.",
 "How should you describe your company?": "Plain words that anyone understands are clearer than jargon.",
 "What matters most when you deliver a pitch on stage?": "A simple story, delivered clearly and well practised, is what an audience remembers.",
 "How should slides support your talk?": "Slides should back up what you say with few words and clear visuals, not repeat it.",
 "What is the best way to get ready for a pitch?": "Rehearsing many times, ideally in front of people, is what makes delivery clear and calm.",
};
let n = 0;
// The right answer is not always the first option: the options are rotated so there is no pattern to guess.
const shuffled = ([text, options, correct]) => { const k = (n++ * 3 + 1) % options.length; return { type: 'choice', text, options: options.slice(k).concat(options.slice(0, k)), correct: (correct - k + options.length) % options.length, explain: WHY[text] || undefined }; };

const lesson = (stage, week, title, id, minutes, brief, q, written) => ({
  stage, week, title, brief, minutes,
  videoUrl: 'https://www.youtube.com/watch?v=' + id,
  questions: [
    ...q.map(shuffled),
    { type: 'written', text: written, minWords: 12 },
  ],
});

const WEEKS = [
  [1, 'What is a startup'],
  [2, 'Finding a real problem'],
  [3, 'Talking to users'],
  [4, 'Market and competition'],
  [5, 'Testing and building the solution'],
  [6, 'First customers'],
  [7, 'Business model and pricing'],
  [8, 'Team and co-founders'],
  [9, 'Pitching and fundraising'],
];

const LESSONS = [
  // ---------------- Module 1: What is a startup ----------------
  lesson('ideation', 1, 'What is a Startup? [Startups Explained]', '8Pi-FVQ0RL8', 6,
    'A short explainer of what a startup is and how it differs from an ordinary small business. Start here if the word is new to you.', [
      ['What makes a startup different from most small businesses?', ['It is built to grow very fast and reach a very large number of customers', 'It always sells online', 'It never needs customers', 'It must have more than 100 staff'], 0],
      ['Which is the best description of a startup in its early days?', ['A young company still searching for a product many people want and a way to grow', 'A company with a proven, stable business', 'A government project', 'Any company that uses computers'], 0],
      ['Why do many startups raise money from investors?', ['To grow quickly before they make enough money to pay for that growth themselves', 'Because the law requires it', 'So they do not have to talk to customers', 'Because startups are not allowed to earn money'], 0],
    ], 'In your own words, what is a startup? Name one startup you know and the problem it solves.'),

  lesson('ideation', 1, "Startup vs Small Business. What's the difference?", 'k26DOtwPN7s', 5,
    'Slidebean on what separates a startup from a small business: growth, scale, risk and how each is funded.', [
      ['A local bakery and a fast-growing delivery app are both businesses. What usually makes the app a startup?', ['It aims to grow very fast and serve a huge number of customers', 'It sells food', 'It has a logo', 'It has one owner'], 0],
      ['How is a small business usually funded, compared with a startup?', ['Often from the owner\'s savings, loans and its own profits, while a startup often raises investment to grow fast', 'Small businesses always raise venture capital', 'Neither ever needs money', 'Startups are only funded by the government'], 0],
      ['Which statement is true?', ['A small business is not worse than a startup: they aim for different kinds of growth', 'Every small business is a failed startup', 'Startups never make money', 'A small business cannot grow at all'], 0],
    ], 'Think of a business near you. Is it a small business or a startup? Explain why, using what you learned.'),

  lesson('ideation', 1, "The Student's Guide To Becoming A Successful Startup Founder", 'O5KCB2p6SB8', 16,
    "Y Combinator's advice for students: how to begin while still in school, how to find an idea and a co-founder, and what to expect.", [
      ['What is a sensible way for a student to begin?', ['Start small: build things and work on real problems while still in school', 'Wait until you have ten years of work experience', 'Raise money before you have any idea', 'Wait for someone to give you an idea'], 0],
      ['Where do many student founders find a co-founder?', ['Among people they already know and have worked with, such as classmates', 'From a random advert', 'Only from investors', 'They never need anyone'], 0],
      ['Why is school a good time to try building something?', ['You have time to learn and experiment, and a failed try costs relatively little', 'Students are not allowed to fail', 'Investors only fund students', 'There is no competition for students'], 0],
    ], 'What is one thing you could start building or exploring this term while still in school? Who could you do it with?'),

  // ---------------- Module 2: Finding a real problem ----------------
  lesson('ideation', 2, 'Paul Graham on How to Get Startup Ideas', 'FlCWg-KkUN4', 4,
    'A short clip: the way to get startup ideas is not to try to think of them, but to notice problems around you.', [
      ['According to the clip, what is the best way to get startup ideas?', ['Sit down and brainstorm until one feels right', 'Notice problems in your own life and the world around you', 'Wait for an investor to suggest one', 'Copy last year\'s most funded startups'], 1],
      ['What goes wrong when you sit down to "think of" a startup idea?', ['You tend to come up with ideas that sound plausible but that nobody actually needs', 'You always pick something too small', 'You can only think of ideas that already exist', 'It takes too long to write down'], 0],
      ['Which is the better starting point?', ['A problem you have felt yourself', 'A word that sounds exciting, like "AI"', 'A market you know nothing about', 'An idea your competitor just launched'], 0],
    ], 'Think of something that annoyed you this week. Describe it in a few sentences and say who else might have the same problem.'),

  lesson('ideation', 2, 'How to Get and Evaluate Startup Ideas', 'Th8JoIan4dg', 12,
    'Jared Friedman (YC) on where good ideas come from, the mistakes people make, and how to judge yours.', [
      ['Which of these is a common mistake when picking a startup idea?', ['Starting from a problem you know well', 'Building a solution first and then hunting for a problem it fits', 'Talking to users before you build', 'Choosing a market that is growing'], 1],
      ['Which question helps you judge an idea?', ['Will my friends think it sounds cool?', 'Am I the right person to solve this, and do I understand it deeply?', 'Does it use the newest technology?', 'Has nobody ever tried anything like it?'], 1],
      ['Why is a big or fast-growing market a good sign?', ['Even a small share of it can become a large business', 'It guarantees customers will buy', 'It means you do not need a good product', 'It means there will be no competition'], 0],
      ['Where do the best ideas often come from?', ['Problems the founders know well from their own work or life', 'Brainstorming a list of trendy words', 'Copying the biggest company in another country', 'Asking an investor what to build'], 0],
    ], 'Write down two problems you have personally noticed in the last month. Which one do you understand better, and why?'),

  lesson('ideation', 2, 'Tarpit Ideas: The Sequel', 'GU9iT7MW0rs', 8,
    'YC on "tarpit" ideas: ideas that sound great, attract many founders, and keep failing for reasons that are hard to see up front.', [
      ['What is a "tarpit idea"?', ['An idea that sounds great and attracts many founders, but keeps failing for reasons that are hard to see up front', 'An idea that only works in one country', 'An idea with no competitors', 'An idea that needs a lot of money to start'], 0],
      ['Why do tarpit ideas trap so many founders?', ['They look like an obvious problem with an easy solution, so many people try and fail', 'They are always illegal', 'Investors refuse to talk about them', 'They need very rare technology'], 0],
      ['What should you do if your idea might be a tarpit?', ['Find out why earlier attempts failed and only continue if you have a specific new insight', 'Launch faster than everyone else', 'Ignore the others and assume they were bad at it', 'Drop the idea without checking anything'], 0],
    ], 'Can you think of an idea that sounds obvious but that you suspect many people have tried? What might make it hard?'),

  // ---------------- Module 3: Talking to users ----------------
  lesson('problem', 3, 'How to Talk to Users', 'MT4Ig2uqjTc', 10,
    'Eric Migicovsky on user interviews: ask about what people actually did, never pitch, and listen more than you talk.', [
      ['What should you ask users about?', ['What they actually did in the past and how they handle the problem today', 'Whether they would use your idea in the future', 'Which features they would like', 'How much they would pay for something that does not exist yet'], 0],
      ['What should you avoid in a user conversation?', ['Pitching your idea and asking whether they like it', 'Listening carefully', 'Asking about their last experience with the problem', 'Taking notes'], 0],
      ['How should you treat a compliment like "that sounds great"?', ['As noise: look for facts and commitment instead', 'As proof that people will buy it', 'As a reason to stop asking questions', 'As a reason to raise your price'], 0],
      ['Who should do most of the talking in an interview?', ['The user', 'You', 'Both equally', 'Nobody, it should be a survey'], 0],
    ], 'Write three questions you would ask someone who has the problem you care about. Make them about the past, not the future.'),

  lesson('problem', 3, 'The Jobs to Be Done Theory', 'Stc0beAxavY', 5,
    'Clay Christensen\'s milkshake story: customers "hire" products to do a job. Find the job and you find the real problem.', [
      ['What does "jobs to be done" mean?', ['People buy a product to make progress on something they are trying to get done', 'Every product must create jobs for people', 'Customers always know exactly what they want', 'Products should be built for a typical age group'], 0],
      ['In the milkshake story, why were many people buying milkshakes in the morning?', ['They "hired" it to make a boring commute better and to keep them full until lunch', 'It was the cheapest breakfast', 'They were celebrating', 'It was healthier than coffee'], 0],
      ['What do you learn by looking at the "job" instead of only the customer\'s age or income?', ['The real reason people choose a product, which shows the real problem', 'Which customers are the cheapest to reach', 'How much to charge', 'Which competitor to copy'], 0],
    ], 'Think of a product you use often. What "job" did you hire it to do?'),

  lesson('problem', 3, 'How to Get and Test Startup Ideas', 'vDXkpJw16os', 6,
    'Michael Seibel (YC) on where good ideas come from and how to test them quickly before you commit.', [
      ['What does the talk suggest you do to test an idea?', ['Test it quickly and cheaply with real people before you commit', 'Build the full product first', 'Ask your family if they like it', 'Wait until you have funding'], 0],
      ['Why test an idea quickly?', ['So you do not spend months on something people do not want', 'Because investors demand it', 'To get free publicity', 'Because ideas expire after a week'], 0],
      ['Where should you look for ideas worth testing?', ['In your own experience and the problems around you', 'In a list of the most popular app categories', 'Only in industries you have never worked in', 'In whatever your competitors are doing this month'], 0],
    ], 'Pick one idea you have. In two or three sentences, how would you test it this week without building anything?'),

  // ---------------- Module 4: Market and competition ----------------
  lesson('market', 4, 'How to Calculate Total Addressable Market (TAM)', 'M_RMTC2YmXY', 10,
    'TAM, SAM and SOM, and why investors trust a bottom-up number over a top-down guess.', [
      ['What does TAM stand for?', ['Total addressable market', 'Target audience metric', 'Time and money', 'Technical architecture model'], 0],
      ['What is SAM?', ['The part of the market your product can realistically serve', 'The whole world market', 'Only the customers you already have', 'The size of your team'], 0],
      ['Which is a bottom-up estimate?', ['The number of customers you can reach multiplied by what each pays per year', '"If we get 1% of a huge global market, we are rich"', 'The size of the whole industry in a report', 'The valuation of a competitor'], 0],
      ['Why do investors trust bottom-up numbers more?', ['They are built from real quantities like customers and price, so they are more believable', 'They are always bigger', 'They are easier to copy from the internet', 'They do not need any assumptions'], 0],
    ], 'Try a rough bottom-up estimate for your idea: how many people could you reach, and what might each pay in a year?'),

  lesson('market', 4, 'Competition is for Losers', '3Fx5Q8xGU8k', 20,
    'Peter Thiel\'s lecture on why great startups aim to own a small market outright instead of fighting head-on in a crowded one.', [
      ['What does Thiel argue great startups should do?', ['Aim to dominate a small market and offer something unique, not fight in a crowded one', 'Copy the market leader and charge less', 'Compete as hard as possible', 'Avoid having any customers at first'], 0],
      ['What tends to happen to profits when many businesses compete head-on?', ['Competition tends to compete the profits away', 'Profits grow for everyone', 'Profits stay the same', 'Profits stop mattering'], 0],
      ['Where does he suggest a company should start?', ['In a small market it can dominate, then expand', 'In the biggest market available', 'In many markets at once', 'In a market with the most competitors'], 0],
    ], 'What small group of people could you serve better than anyone else? Describe them.'),

  lesson('market', 4, 'How to Nail Product Positioning', 'tlfSkPdQDSU', 10,
    'April Dunford on positioning your product against the alternatives your customers actually consider.', [
      ['Good positioning starts with understanding...', ['The alternatives customers would use if your product did not exist', 'Your logo and your colours', 'Your pricing page', 'Your investors\' opinions'], 0],
      ['In this approach, "unique attributes" are...', ['Things your product has that the alternatives do not', 'Things everyone in your market has', 'Your team members\' skills only', 'Features you plan to build someday'], 0],
      ['Who should you position your product for?', ['The customers who care most about the value only you offer', 'Everyone who could possibly buy it', 'Only the biggest companies', 'Whoever your competitor targets'], 0],
    ], 'Who or what does a customer use today instead of your idea? Name at least two alternatives.'),

  // ---------------- Module 5: Testing and building the solution ----------------
  lesson('validation', 5, 'An Introduction to Pretotyping: The Palm Pilot Examples', 'LfbLRT4QtWs', 3,
    'Alberto Savoia on the Palm Pilot story: the founder carried a block of wood in his pocket to test the idea before building anything.', [
      ['Why did the Palm Pilot founder carry a block of wood in his pocket?', ['To test whether he would really use such a device before building it', 'As a lucky charm', 'To show investors a finished product', 'To protect his phone'], 0],
      ['What does the Palm Pilot story show about testing ideas?', ['You can learn a lot from a cheap pretend version before you spend money on the real thing', 'You must build the full product first', 'Wood is better than plastic', 'Testing is only for big companies'], 0],
    ], 'What "block of wood" could you make for your idea: a cheap pretend version you could test this week?'),

  lesson('validation', 5, 'Build the Right It', '3sUozPcH4fY', 25,
    'Alberto Savoia on pretotyping: test whether people want it before you build it.', [
      ['What is "pretotyping"?', ['Testing whether people want an idea before you build it, using cheap fake versions', 'Building a finished prototype quickly', 'Writing a long business plan', 'Hiring a design agency'], 0],
      ['What is the main point of "build the right it" before "build it right"?', ['First make sure the thing is worth building, then worry about doing it well', 'Always build the most polished version first', 'Never build anything', 'Copy something that already exists'], 0],
      ['Which kind of evidence is stronger?', ['What people actually do or pay, because they have "skin in the game"', 'What people say they would do', 'What your friends say', 'What you feel is true'], 0],
    ], 'Describe a very cheap way (no code, no big spend) you could test whether people want your idea.'),

  lesson('validation', 5, 'How to Plan an MVP', '1hHMwLxN6EM', 6,
    'Michael Seibel (YC) on scoping a ridiculously simple first version so you can get it in front of users fast.', [
      ['What should a first version (MVP) be?', ['Ridiculously simple: just enough to test the core idea with real users', 'Complete, with every feature planned', 'A copy of the market leader', 'A design mockup that never gets used'], 0],
      ['Why get a first version out early?', ['To learn from real users sooner', 'To impress investors with the code', 'Because deadlines are important in themselves', 'To avoid talking to users'], 0],
      ['What should you leave out of an MVP?', ['Anything not needed to test your main assumption', 'The core feature', 'Anything users asked for', 'The way people pay'], 0],
    ], 'What is the one thing your MVP must prove? What would you leave out for now?'),

  // ---------------- Module 6: First customers ----------------
  lesson('validation', 6, 'How to Get Your First Customers', 'hyYCn_kAngI', 8,
    'Gustaf Alstromer (YC) on finding your first customers by hand: who to talk to, how to reach them, and asking for payment early.', [
      ['How do most startups find their first customers?', ['By hand, one at a time', 'By buying a lot of adverts', 'By waiting for press coverage', 'By hiring a big sales team'], 0],
      ['Why ask for payment early?', ['It shows real demand much better than compliments do', 'It makes the company look bigger', 'It avoids paying tax', 'It stops people from using the product'], 0],
      ['What kind of work does the talk recommend early on?', ['Things that do not scale, like reaching out to people personally', 'Only automated marketing', 'Only building new features', 'Waiting for people to find you'], 0],
    ], 'Name five people or places where your first customers could be found. How would you contact the first one?'),

  lesson('validation', 6, 'How to Get Your First 10 Customers', '_FBivfgOvuE', 5,
    'YC on the unscalable, one-by-one work of landing your first ten customers.', [
      ['How should you think about your first ten customers?', ['Win them one by one with personal effort', 'Get them all at once with a big launch', 'Buy them with adverts', 'Wait for press coverage'], 0],
      ['Why is work that does not scale worth it at this stage?', ['You learn exactly what customers need and build strong early relationships', 'It is cheaper forever', 'Investors require it', 'It means you never need a product'], 0],
    ], 'List the first people or organisations you would approach as customers, and how you would reach each one.'),

  lesson('validation', 6, '50 Founders Share How They Got Their First Customers', 'NZp5j5hvn9I', 3,
    "Four minutes of real founders saying exactly how they found their first customers. Proof that it's usually done by hand.", [
      ["What do most of the founders' stories have in common?", ['They found their first customers by hand, through direct, personal effort', 'They all ran big advert campaigns', 'Customers found them without any effort', 'They all became famous first'], 0],
      ['What is the lesson for a new founder?', ['Expect early customers to come from manual work like messaging and meeting people', 'Wait until the product is perfect before telling anyone', 'Only use paid adverts', 'Avoid talking to customers'], 0],
    ], 'Which of the ways you heard could work for your idea? Describe how you would try it.'),

  // ---------------- Module 7: Business model and pricing ----------------
  lesson('market', 7, 'Startup Business Models and Pricing', 'oWZbWzAyHAE', 12,
    'Aaron Epstein (YC) on the handful of business models behind nearly every billion-dollar company, and how to price your product.', [
      ['What is a business model?', ['How a company makes money from what it offers', 'The legal form of the company', 'The founders\' job titles', 'The office location'], 0],
      ['Why does pricing matter early?', ['It tells you whether people value what you built enough to pay for it', 'It is only for accountants', 'It cannot be changed ever', 'It only matters after you raise money'], 0],
      ['What should you do to learn the right price?', ['Talk to customers and test prices with real buyers', 'Copy the cheapest competitor', 'Ask your friends to guess', 'Pick a round number and never change it'], 0],
    ], 'How would your idea make money? Describe who pays and roughly for what.'),

  lesson('market', 7, 'Startup Pricing 101', 'jwXlo9gy_k4', 14,
    'Kevin Hale (YC) on pricing: the "pricing thermometer" of cost, price and value, and why most startups charge too little.', [
      ['In the "pricing thermometer", where should your price sit?', ['Between what it costs you to provide and the value it gives the customer', 'Below your cost, to win customers', 'Above the value to the customer', 'Exactly at your cost'], 0],
      ['What mistake do many startups make with pricing?', ['They charge too little', 'They charge far too much', 'They change their price too often', 'They price in another currency'], 0],
      ['What should a price mainly be based on?', ['The value the customer gets', 'Only your costs', 'Whatever the cheapest competitor charges', 'A round number'], 0],
    ], 'What value does your idea give a customer? Based on that, suggest a price and explain it.'),

  lesson('market', 7, 'Unit Economics for Startups', 'AMKgcBzK7cg', 12,
    'Eric Andrews on unit economics: what to measure per customer and why it decides whether you can grow.', [
      ['What are unit economics?', ['The money you make and spend for each single customer or unit sold', 'The cost of your office', 'The number of staff', 'The size of the whole market'], 0],
      ['Why do unit economics matter before you grow?', ['If you lose money on each customer, growing only makes the losses bigger', 'They only matter after you are big', 'Investors never look at them', 'They decide your logo'], 0],
      ['Which pair is usually compared?', ['What it costs to win a customer, and how much that customer brings in over time', 'Your rent and your salary', 'Likes and followers', 'Revenue and the number of founders'], 0],
    ], 'For your idea, what would one customer pay you, and what would it roughly cost to win and serve them?'),

  // ---------------- Module 8: Team and co-founders ----------------
  lesson('market', 8, 'How To Find A Co-Founder', 'Fk9BCr5pLTU', 14,
    "Y Combinator's Startup School on where to find a co-founder, what to look for, and how to test a working relationship before you commit.", [
      ['Where do strong co-founders usually come from?', ['People you already know and have worked or studied with', 'Strangers picked at random', 'Whoever has the most money', 'People who agree with everything you say'], 0],
      ['What is a good way to test a co-founder before you commit?', ['Work on a real project together first', 'Sign everything on day one', 'Meet only once', 'Ask a friend to decide for you'], 0],
      ['What should you look for in a co-founder?', ['Skills that complement yours and the same level of commitment', 'Someone exactly like you', 'Someone with no time to give', 'Only a famous name'], 0],
    ], 'What skills would a co-founder need to bring that you do not have? Who could you work with on a small project to test it?'),

  lesson('market', 8, 'Co-founder Mistakes That Kill Companies', 'dlfjs_eEEzs', 7,
    'YC on the co-founder mistakes that quietly kill companies, and how to avoid them before they start.', [
      ['Which of these often breaks founding teams?', ['Avoiding hard conversations about roles, equity and commitment', 'Talking too openly', 'Agreeing on goals early', 'Writing decisions down'], 0],
      ['When should co-founders agree on roles and equity?', ['Early, before problems start', 'Only once the company is rich', 'Never', 'After someone leaves'], 0],
    ], 'Name one hard topic co-founders should talk about early, and how you would raise it.'),

  lesson('market', 8, 'How Much Equity to Give Your Cofounder', '9NhEBVPlJs4', 6,
    'Michael Seibel (YC) on splitting equity with your co-founder, and why being generous avoids a lot of pain later.', [
      ['What does the talk suggest about splitting equity between co-founders?', ['Keep it fair and generous, close to equal, to avoid resentment later', 'Give yourself most of it', 'Decide later when the company is big', 'Give it all to the CEO'], 0],
      ['What is vesting?', ['Equity you earn over time instead of owning on day one', 'A tax paid on shares', 'A type of investor', 'A legal registration'], 0],
      ['Why use vesting between co-founders?', ['So someone who leaves early does not walk away with a large share', 'To reduce the number of shares', 'Because investors ask for logos', 'To avoid talking about roles'], 0],
    ], 'If you are working with a co-founder, how have you or would you talk about equity? If not, what worries you about it?'),

  // ---------------- Module 9: Pitching and fundraising ----------------
  lesson('pitching', 9, 'How to Pitch Your Startup', '17XZGUX_9iM', 18,
    'Kevin Hale (YC) on how to pitch your startup: package your idea so an investor understands it quickly.', [
      ['What should a pitch make clear first?', ['What you do and the problem you solve, quickly', 'The full history of the team', 'Every feature you plan to build', 'A long story about the whole industry'], 0],
      ['Why keep a pitch simple and clear?', ['Investors hear many pitches and must understand yours quickly', 'Long pitches are not allowed', 'Simple pitches always get money', 'So you do not need to practise'], 0],
      ['How should you describe your company?', ['In plain words anyone can understand, without jargon', 'With as many buzzwords as possible', 'Only with numbers', 'In technical terms only experts know'], 0],
    ], 'Write a one or two sentence description of your idea that a friend outside tech would understand.'),

  lesson('pitching', 9, 'Demo Day: How to Deliver a Startup Pitch Deck', 'IO11PLB2UV8', 6,
    'Slidebean on how to deliver a startup pitch deck on stage at Demo Day.', [
      ['What matters most when you deliver a pitch on stage?', ['Clear, practised delivery that tells a simple story', 'Reading every word on each slide', 'Speaking as fast as possible', 'Using as many slides as possible'], 0],
      ['How should slides support your talk?', ['Few words and clear visuals that back up what you say', 'Long paragraphs to read aloud', 'Tiny text with every detail', 'Nothing to do with what you say'], 0],
      ['What is the best way to get ready for a pitch?', ['Rehearse it many times, ideally in front of other people', 'Make it up on the day', 'Only practise in your head', 'Learn the slides by heart without saying them aloud'], 0],
    ], 'Pick the three slides that matter most in your pitch and say what each one would show.'),

  lesson('pitching', 9, 'How Startup Fundraising Works', 'zBUhQPPS9AY', 8,
    'Brad Flora (YC) on seven myths about raising a first round, and why investor rejection is a normal part of the process.', [
      ['How should you read an investor saying no?', ['As a normal part of raising money, not proof the idea is bad', 'As the end of the company', 'As a reason to stop talking to investors', 'As an insult'], 0],
      ['What is this talk mainly about?', ['Myths about raising a first round and how fundraising really works', 'How to write your first line of code', 'How to register a company', 'How to hire a sales team'], 0],
    ], 'Tell the story of your idea in three or four sentences: who has the problem, what happens to them today, and what you would change.'),
];

// "About this module" for each module, used only where the team has not written its own.
const ABOUT = {
  1: 'Start here. What a startup actually is, how it differs from a small business, and how students start one while still in school.',
  2: 'Good startups start from a real problem, not a clever idea. Learn to notice problems around you and to spot ideas that look good but trap founders.',
  3: 'Find out whether the problem is real by talking to the people who have it: what to ask, what to listen for, and what they are really trying to get done.',
  4: 'How big could this be, who else is solving it, and where you can win: market size, competition and positioning.',
  5: 'Test whether people want your solution before you build much, then build the simplest first version that proves it.',
  6: 'How founders really win their first customers: one by one, by hand.',
  7: 'How your startup makes money: business models, pricing, and whether each customer is worth more than they cost.',
  8: 'Who you build with: finding a co-founder, avoiding the mistakes that break teams, and splitting equity fairly.',
  9: 'Tell your story so people understand it and care: how to pitch, how to deliver it on stage, and how fundraising really works.',
};

// A suggested assignment for each module. Added only to a module that has no assignment of its own. Marked out of 10.
const TASKS = {
  1: ['Startup or small business?', 'Pick two businesses you know: one startup and one small business. For each, say what it sells, who its customers are, how it makes money and how it grows. Then explain in a short paragraph what makes one a startup and the other a small business.'],
  2: ['Problem list', 'Write down five problems you or people around you have run into in the last month. For each, say who has it and how often. Pick the one you would most like to work on and explain why you are the right person to solve it.'],
  3: ['Talk to three people', 'Talk to three people who have the problem you picked. Ask about what they actually did the last time it happened, not what they might do. Write up what each person said, what surprised you, and whether the problem looks real.'],
  4: ['Market and competition', 'Make a rough bottom-up estimate of your market (how many people could you reach, and what might each pay in a year). Then list what people use today instead of your idea, and say where you could be clearly better.'],
  5: ['Test it cheaply', 'Design and run one cheap test of your solution, without building the full thing (for example a fake sign-up page, a paper version or doing it by hand). Describe what you did, how many people took part and what you learned.'],
  6: ['First customer plan', 'List the first ten people or organisations who could become customers, and how you would reach each one. Contact at least three of them and report what happened.'],
  7: ['How it makes money', 'Describe who pays, what they pay for and how much. Estimate what it costs to win and serve one customer, and say whether each customer would be worth more than they cost.'],
  8: ['Your founding team', 'Describe the team you have or need: the skills each person brings, the gaps, and how you would split roles and equity. If you are on your own, describe the co-founder you are looking for and where you will look.'],
  9: ['Your pitch', 'Record a pitch of up to three minutes (or write a one-page pitch): the problem, who has it, your solution, what you have learned so far and what you need next. Share the link or the document.'],
};

// Classes built with the first layout (Module 1 was "Ideation") keep their team-made assignments: each one moves to the module
// that now covers its topic (old module number -> new module number).
const OLD_TO_NEW = { 1: 2, 2: 3, 3: 3, 4: 4, 5: 5, 6: 6, 7: 4, 8: 7, 9: 9 };
// A lesson only in the first layout's Module 1: if it is still in Module 1, the class has not been moved to this layout yet.
const OLD_LAYOUT_MARK = 'How to Get and Evaluate Startup Ideas';

// Course order of the lessons (by title, lower case), so lessons sit in this order inside each module whatever order they were added in.
const ORDER = new Map(LESSONS.map((l, i) => [l.title.trim().toLowerCase(), i]));

module.exports = { LESSONS, WEEKS, ABOUT, TASKS, OLD_TO_NEW, OLD_LAYOUT_MARK, ORDER };
