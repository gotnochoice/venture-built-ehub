// Starter Club lessons: one video per lesson, built from the library videos already on the hub, with questions drafted from
// what each talk is about. They are a first draft for the team to skim before the class opens: the multiple choice is marked
// by the hub, so a wrong "right answer" would mark a student wrong. Every lesson also has a written question and a summary.
//
// Fields: stage (the learning path stage), week (1 to 9), minutes (about how long the video is; students cannot hand in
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
 "What is this talk mainly about?": "The talk is about the common myths of raising a first round and how it really works."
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
  [1, 'Ideation'], [2, 'Ideas and the problem'], [3, 'Talking to users'], [4, 'The solution'], [5, 'Validation'],
  [6, 'First customers'], [7, 'Market and basics'], [8, 'Business basics'], [9, 'Pitching and storytelling'],
];

const LESSONS = [
  // ---------------- Ideation ----------------
  lesson('ideation', 1, 'How to Get and Evaluate Startup Ideas', 'Th8JoIan4dg', 12,
    'Jared Friedman (YC) on where good ideas come from, the mistakes people make, and how to judge yours.', [
      ['Which of these is a common mistake when picking a startup idea?', ['Starting from a problem you know well', 'Building a solution first and then hunting for a problem it fits', 'Talking to users before you build', 'Choosing a market that is growing'], 1],
      ['Which question helps you judge an idea?', ['Will my friends think it sounds cool?', 'Am I the right person to solve this, and do I understand it deeply?', 'Does it use the newest technology?', 'Has nobody ever tried anything like it?'], 1],
      ['Why is a big or fast-growing market a good sign?', ['Even a small share of it can become a large business', 'It guarantees customers will buy', 'It means you do not need a good product', 'It means there will be no competition'], 0],
      ['Where do the best ideas often come from?', ['Problems the founders know well from their own work or life', 'Brainstorming a list of trendy words', 'Copying the biggest company in another country', 'Asking an investor what to build'], 0],
    ], 'Write down two problems you have personally noticed in the last month. Which one do you understand better, and why?'),

  lesson('ideation', 1, 'Paul Graham on How to Get Startup Ideas', 'FlCWg-KkUN4', 4,
    'A short clip: the way to get startup ideas is not to try to think of them, but to notice problems around you.', [
      ['According to the clip, what is the best way to get startup ideas?', ['Sit down and brainstorm until one feels right', 'Notice problems in your own life and the world around you', 'Wait for an investor to suggest one', 'Copy last year\'s most funded startups'], 1],
      ['What goes wrong when you sit down to "think of" a startup idea?', ['You tend to come up with ideas that sound plausible but that nobody actually needs', 'You always pick something too small', 'You can only think of ideas that already exist', 'It takes too long to write down'], 0],
      ['Which is the better starting point?', ['A problem you have felt yourself', 'A word that sounds exciting, like "AI"', 'A market you know nothing about', 'An idea your competitor just launched'], 0],
    ], 'Think of something that annoyed you this week. Describe it in a few sentences and say who else might have the same problem.'),

  lesson('ideation', 2, 'Tarpit Ideas: The Sequel', 'GU9iT7MW0rs', 8,
    'YC on "tarpit" ideas: ideas that sound great, attract many founders, and keep failing for reasons that are hard to see up front.', [
      ['What is a "tarpit idea"?', ['An idea that sounds great and attracts many founders, but keeps failing for reasons that are hard to see up front', 'An idea that only works in one country', 'An idea with no competitors', 'An idea that needs a lot of money to start'], 0],
      ['Why do tarpit ideas trap so many founders?', ['They look like an obvious problem with an easy solution, so many people try and fail', 'They are always illegal', 'Investors refuse to talk about them', 'They need very rare technology'], 0],
      ['What should you do if your idea might be a tarpit?', ['Find out why earlier attempts failed and only continue if you have a specific new insight', 'Launch faster than everyone else', 'Ignore the others and assume they were bad at it', 'Drop the idea without checking anything'], 0],
    ], 'Can you think of an idea that sounds obvious but that you suspect many people have tried? What might make it hard?'),

  // ---------------- Problem ----------------
  lesson('problem', 2, 'How to Get and Test Startup Ideas', 'vDXkpJw16os', 6,
    'Michael Seibel (YC) on where good ideas come from and how to test them quickly before you commit.', [
      ['What does the talk suggest you do to test an idea?', ['Test it quickly and cheaply with real people before you commit', 'Build the full product first', 'Ask your family if they like it', 'Wait until you have funding'], 0],
      ['Why test an idea quickly?', ['So you do not spend months on something people do not want', 'Because investors demand it', 'To get free publicity', 'Because ideas expire after a week'], 0],
      ['Where should you look for ideas worth testing?', ['In your own experience and the problems around you', 'In a list of the most popular app categories', 'Only in industries you have never worked in', 'In whatever your competitors are doing this month'], 0],
    ], 'Pick one idea you have. In two or three sentences, how would you test it this week without building anything?'),

  lesson('problem', 2, 'The Jobs to Be Done Theory', 'Stc0beAxavY', 5,
    'Clay Christensen\'s milkshake story: customers "hire" products to do a job. Find the job and you find the real problem.', [
      ['What does "jobs to be done" mean?', ['People buy a product to make progress on something they are trying to get done', 'Every product must create jobs for people', 'Customers always know exactly what they want', 'Products should be built for a typical age group'], 0],
      ['In the milkshake story, why were many people buying milkshakes in the morning?', ['They "hired" it to make a boring commute better and to keep them full until lunch', 'It was the cheapest breakfast', 'They were celebrating', 'It was healthier than coffee'], 0],
      ['What do you learn by looking at the "job" instead of only the customer\'s age or income?', ['The real reason people choose a product, which shows the real problem', 'Which customers are the cheapest to reach', 'How much to charge', 'Which competitor to copy'], 0],
    ], 'Think of a product you use often. What "job" did you hire it to do?'),

  lesson('problem', 3, 'How to Talk to Users', 'MT4Ig2uqjTc', 10,
    'Eric Migicovsky on user interviews: ask about what people actually did, never pitch, and listen more than you talk.', [
      ['What should you ask users about?', ['What they actually did in the past and how they handle the problem today', 'Whether they would use your idea in the future', 'Which features they would like', 'How much they would pay for something that does not exist yet'], 0],
      ['What should you avoid in a user conversation?', ['Pitching your idea and asking whether they like it', 'Listening carefully', 'Asking about their last experience with the problem', 'Taking notes'], 0],
      ['How should you treat a compliment like "that sounds great"?', ['As noise: look for facts and commitment instead', 'As proof that people will buy it', 'As a reason to stop asking questions', 'As a reason to raise your price'], 0],
      ['Who should do most of the talking in an interview?', ['The user', 'You', 'Both equally', 'Nobody, it should be a survey'], 0],
    ], 'Write three questions you would ask someone who has the problem you care about. Make them about the past, not the future.'),

  // ---------------- Solution ----------------
  lesson('solution', 4, 'How to Nail Product Positioning', 'tlfSkPdQDSU', 10,
    'April Dunford on positioning your product against the alternatives your customers actually consider.', [
      ['Good positioning starts with understanding...', ['The alternatives customers would use if your product did not exist', 'Your logo and your colours', 'Your pricing page', 'Your investors\' opinions'], 0],
      ['In this approach, "unique attributes" are...', ['Things your product has that the alternatives do not', 'Things everyone in your market has', 'Your team members\' skills only', 'Features you plan to build someday'], 0],
      ['Who should you position your product for?', ['The customers who care most about the value only you offer', 'Everyone who could possibly buy it', 'Only the biggest companies', 'Whoever your competitor targets'], 0],
    ], 'Who or what does a customer use today instead of your idea? Name at least two alternatives.'),

  lesson('solution', 4, 'Competition is for Losers', '3Fx5Q8xGU8k', 20,
    'Peter Thiel\'s lecture on why great startups aim to own a small market outright instead of fighting head-on in a crowded one.', [
      ['What does Thiel argue great startups should do?', ['Aim to dominate a small market and offer something unique, not fight in a crowded one', 'Copy the market leader and charge less', 'Compete as hard as possible', 'Avoid having any customers at first'], 0],
      ['What tends to happen to profits when many businesses compete head-on?', ['Competition tends to compete the profits away', 'Profits grow for everyone', 'Profits stay the same', 'Profits stop mattering'], 0],
      ['Where does he suggest a company should start?', ['In a small market it can dominate, then expand', 'In the biggest market available', 'In many markets at once', 'In a market with the most competitors'], 0],
    ], 'What small group of people could you serve better than anyone else? Describe them.'),

  // ---------------- Validation ----------------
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

  lesson('validation', 6, 'How to Get Your First Customers', 'hyYCn_kAngI', 8,
    'Gustaf Alstromer (YC) on finding your first customers by hand: who to talk to, how to reach them, and asking for payment early.', [
      ['How do most startups find their first customers?', ['By hand, one at a time', 'By buying a lot of adverts', 'By waiting for press coverage', 'By hiring a big sales team'], 0],
      ['Why ask for payment early?', ['It shows real demand much better than compliments do', 'It makes the company look bigger', 'It avoids paying tax', 'It stops people from using the product'], 0],
      ['What kind of work does the talk recommend early on?', ['Things that do not scale, like reaching out to people personally', 'Only automated marketing', 'Only building new features', 'Waiting for people to find you'], 0],
    ], 'Name five people or places where your first customers could be found. How would you contact the first one?'),

  // ---------------- Market and basics ----------------
  lesson('market', 7, 'How to Calculate Total Addressable Market (TAM)', 'M_RMTC2YmXY', 10,
    'TAM, SAM and SOM, and why investors trust a bottom-up number over a top-down guess.', [
      ['What does TAM stand for?', ['Total addressable market', 'Target audience metric', 'Time and money', 'Technical architecture model'], 0],
      ['What is SAM?', ['The part of the market your product can realistically serve', 'The whole world market', 'Only the customers you already have', 'The size of your team'], 0],
      ['Which is a bottom-up estimate?', ['The number of customers you can reach multiplied by what each pays per year', '"If we get 1% of a huge global market, we are rich"', 'The size of the whole industry in a report', 'The valuation of a competitor'], 0],
      ['Why do investors trust bottom-up numbers more?', ['They are built from real quantities like customers and price, so they are more believable', 'They are always bigger', 'They are easier to copy from the internet', 'They do not need any assumptions'], 0],
    ], 'Try a rough bottom-up estimate for your idea: how many people could you reach, and what might each pay in a year?'),

  lesson('market', 7, 'How Much Equity to Give Your Cofounder', '9NhEBVPlJs4', 6,
    'Michael Seibel (YC) on splitting equity with your co-founder, and why being generous avoids a lot of pain later.', [
      ['What does the talk suggest about splitting equity between co-founders?', ['Keep it fair and generous, close to equal, to avoid resentment later', 'Give yourself most of it', 'Decide later when the company is big', 'Give it all to the CEO'], 0],
      ['What is vesting?', ['Equity you earn over time instead of owning on day one', 'A tax paid on shares', 'A type of investor', 'A legal registration'], 0],
      ['Why use vesting between co-founders?', ['So someone who leaves early does not walk away with a large share', 'To reduce the number of shares', 'Because investors ask for logos', 'To avoid talking about roles'], 0],
    ], 'If you are working with a co-founder, how have you or would you talk about equity? If not, what worries you about it?'),

  lesson('market', 8, 'Startup Business Models and Pricing', 'oWZbWzAyHAE', 12,
    'Aaron Epstein (YC) on the handful of business models behind nearly every billion-dollar company, and how to price your product.', [
      ['What is a business model?', ['How a company makes money from what it offers', 'The legal form of the company', 'The founders\' job titles', 'The office location'], 0],
      ['Why does pricing matter early?', ['It tells you whether people value what you built enough to pay for it', 'It is only for accountants', 'It cannot be changed ever', 'It only matters after you raise money'], 0],
      ['What should you do to learn the right price?', ['Talk to customers and test prices with real buyers', 'Copy the cheapest competitor', 'Ask your friends to guess', 'Pick a round number and never change it'], 0],
    ], 'How would your idea make money? Describe who pays and roughly for what.'),

  // ---------------- Pitching and storytelling ----------------
  lesson('pitching', 9, 'How Startup Fundraising Works', 'zBUhQPPS9AY', 8,
    'Brad Flora (YC) on seven myths about raising a first round, and why investor rejection is a normal part of the process.', [
      ['How should you read an investor saying no?', ['As a normal part of raising money, not proof the idea is bad', 'As the end of the company', 'As a reason to stop talking to investors', 'As an insult'], 0],
      ['What is this talk mainly about?', ['Myths about raising a first round and how fundraising really works', 'How to write your first line of code', 'How to register a company', 'How to hire a sales team'], 0],
    ], 'Tell the story of your idea in three or four sentences: who has the problem, what happens to them today, and what you would change.'),
];

module.exports = { LESSONS, WEEKS };
