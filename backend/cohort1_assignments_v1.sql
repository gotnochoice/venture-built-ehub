-- Cohort 1: the practical assignments, one set for every week of the 12-week plan.
--
-- Run this AFTER the timetable file (cohort1_timetable_ALL.sql), because it adds each assignment to its week by week number.
-- Every assignment is practical, asks for evidence (numbers, quotes, a link), and builds one part of the pitch deck.
-- Safe to run again: an assignment that is already in a week (same title) is skipped, so nothing is doubled.
-- It does NOT remove anything already there, and it does NOT post announcements or send emails.
-- To change the wording afterwards, tell Claude. (Some weeks carry two or three assignments: 18 in all.)

DO $$
DECLARE
  v_cohort UUID;
  v_week UUID;
  r RECORD;
  v_added INT := 0;
BEGIN
  SELECT id INTO v_cohort FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' ORDER BY created_at LIMIT 1;
  IF v_cohort IS NULL THEN
    RAISE EXCEPTION 'No Cohort named "Cohort 1" was found. Nothing was changed.';
  END IF;

  FOR r IN SELECT * FROM (VALUES

    (1, 'Founder agreement draft', 'Team', $b$Week 1 is about the team. Write a first draft of your founder agreement. Do this even if you are building alone: write it for the co-founder you would want.

Cover each of these, in a sentence or two with your reasoning:
1. Who does what: each founder's role, and who has the final say on each area.
2. Equity: the split between founders and why it is fair. Add vesting (the usual is 4 years with a 1-year cliff).
3. Time and money: hours per week each founder commits, and whether anyone is full time.
4. Decisions: how you decide, and what you do when you disagree and are stuck.
5. Leaving: what happens to a founder's shares if they leave in month 3, month 12 or year 3.
6. Ownership of work: everything built for the company belongs to the company.
7. Conflict: how you will raise a problem with each other early, before it turns into a fight.

If you have co-founders: every founder reads it and says what they would change. Hand in the draft and one line from each founder on what they disagree with.
If you are solo: write it as if you had a co-founder, and say what kind of person you are looking for and why.

YC standard: the agreement is boring and clear, and it is written now, while everyone is still friends.$b$),

    (1, 'Founder fit sheet: strengths, weaknesses and how you complement each other', 'Team', $b$This feeds the shared sheet that everyone in the cohort can see, so founders can find the missing piece in their team.

Fill in the shared founder sheet (the link is posted in the cohort group) and paste the same answers here:
1. Your three strongest skills (for example building the product, selling, operations, design, money, research).
2. Your three real weaknesses, the things you avoid or are not good at yet.
3. How you work: fast or careful, alone or with people, what you do when stuck.
4. The hours per week you can give, and the next 6 months of your life in one line.
5. The person who would complete you: what skills they need, and what kind of person they are.
6. If you already have co-founders: for each one, what they are better at than you, and what you are better at than them.

Be honest. A weakness you hide now becomes the thing that breaks the company in year two.$b$),

    (2, 'Who your customers are: the 15% you want to win each year', 'Problem', $b$Before you test the problem, get specific about who has it.

1. Write the customer in one sentence: who they are, where they are, and what they do today about the problem.
2. How many of them are there (people or businesses) in your starting area? Say where the number comes from.
3. Take 15% of that number. That is the share of them you are aiming to win each year. Write the number.
4. Who is in that first 15%: the people most pained by the problem, who will switch first. Describe them clearly enough that you could go and find them tomorrow.
5. Name 10 real people or businesses that fit. These are your first interviews.

If your answer is "everyone", it is wrong. Narrow it until you can name them.$b$),

    (2, 'Problem validation: talk to real people (The Mom Test)', 'Problem', $b$Prove the problem is real and painful. Use the Mom Test rules: ask about their life, not your idea. Ask about the past, not the future ("tell me about the last time"). Never pitch. Listen more than you talk.

Do at least 10 conversations, in person or on a call, or send a Google Form to at least 25 people and talk to 5 of the people who reply. Speak to the customer and also to people around them: the person who pays, the person who tried and quit, someone who lost money or time to the problem. Their view is different from the customer's, and you need both.

Hand in:
1. A link to your Google Form (or your call notes) and the number of people you reached.
2. The 3 strongest things people said, word for word.
3. How many of them already do something about the problem today, and what they spend (money or time).
4. The most surprising thing you learned, and what you were wrong about.
5. How deep it goes: on a scale of 1 to 5, how much does it hurt, and how do you know?
6. Your problem statement, rewritten using only what you learned. If the evidence says the problem is weak, say so and say what you will do about it.

YC standard: "I talked to 10 people and 7 are paying for a bad fix" is evidence. "People said it was a good idea" is not.$b$),

    (3, 'Solution validation: build the smallest version and beta test it', 'Solution', $b$Build the smallest thing that solves the core of the problem: a clickable prototype, a landing page, a concierge version where you do it by hand, or a working demo. Do not build everything. Build what you can put in front of people this week.

Get at least 5 real people (not your friends who will be polite) to use it while you watch. Do not explain it to them. Write down where they get stuck.

Hand in:
1. A link to what you built, and how many people tested it.
2. What they did: how many finished the main task, how many came back or asked for more.
3. The top 3 complaints or points of confusion, and what you will change.
4. Ask each tester: "How would you feel if you could no longer use this?" Count how many say "very disappointed". Anything under about 40% means it is not there yet.
5. A commitment ask: did anyone pay, pre-order, join a waitlist with their real details, or introduce you to someone? Count each.
6. The one thing you will change before next week, and why.

YC standard: ship something ugly, watch people use it, and change it quickly.$b$),

    (4, 'Market size: TAM, SAM and SOM', 'Market', $b$Show how big the market is and where you sit in it. Use the method from the class notes. Show your working, not just the answer.

1. TAM (total market): everyone who could use something like yours. 2. SAM (serviceable market): the part you can actually reach with your product, place and price. 3. SOM (what you can win): the share you can realistically win in the next 1 to 3 years.

Do it two ways and compare:
- Top-down: start from a published market number and narrow it down. Name the source.
- Bottom-up: number of customers you can reach x what each one pays per year.

Hand in:
1. TAM, SAM and SOM in naira (and dollars if you use them) and the sums behind each.
2. A line showing where your startup sits, and why you start in that spot.
3. Your 3 weakest assumptions, and how you will check each one.
4. Does the market get big enough for an investor to care? Say yes or no and why.

YC standard: a believable small number built from real data beats a huge number copied from a report.$b$),

    (4, 'Competitor metrics', 'Market', $b$Make a simple table of at least 5 competitors. Include direct competitors (same thing), indirect competitors (a different way of solving the same problem), and the thing people do now instead (a spreadsheet, a friend, doing nothing).

For each one, find the real numbers you can: what they charge, how many users or customers they have, how long they have existed, how much they raised, what people complain about in reviews.

Hand in:
1. The table (a link to a sheet is fine).
2. The one thing each competitor does better than you, honestly.
3. The one thing you do that they cannot or will not do.
4. The competitor most likely to kill you, and how you would respond.

YC standard: a founder who says "we have no competitors" has not looked hard enough.$b$),

    (4, 'Business model and your first customers', 'Business model', $b$From the business model class: decide how you make money and who pays first.

1. How the money comes in: price, how often it is paid, who pays (the user or someone else).
2. Why this price: what you tested it against (the competitors' prices, what interviewees said they pay today).
3. Your first 10 paying customers: names, why each one, and how you will reach each.
4. The one early sign that you have product-market fit, and the number you will watch to know.

Reach out to at least 3 of the 10 this week and say what happened.$b$),

    (5, 'Financial model', 'Traction and economics', $b$Build your financial model in a spreadsheet and hand in the link. Keep every assumption in one place so a change updates everything.

Include:
1. Price and what it costs you to serve one customer (so your gross margin).
2. CAC (what it costs to win one customer) and LTV (what one customer is worth over their life). Show LTV divided by CAC and the months to pay back your CAC.
3. Monthly costs: team, tools, marketing, everything. Your burn rate and runway, based on the money you have or plan to raise.
4. A 12-month forecast with month-by-month customers and revenue, with a bad case and a good case.
5. A short note of your 5 riskiest assumptions and how you will test each.

YC standard: you know your numbers. An investor who asks "what is your CAC?" gets a number, not a guess.$b$),

    (5, 'Holiday task: first paying users and 10 customer conversations (due Fri 8 Jan)', 'Traction and economics', $b$From 23 December to 8 January: use the break to get real. Hand in by Friday 8 January.

1. Talk to at least 10 real potential customers about paying for your solution. Write what each said.
2. Try to get paid. Pre-orders, a first sale, a signed letter of intent, a deposit: all count. Count how many people actually paid or committed in writing, and how much.
3. Put your real numbers into the financial model from this week and say what changed.
4. What you tried that did not work, and what you will do differently.

The target is paying users, not praise. Even one person who pays is worth more than ten who say they like it.$b$),

    (6, 'Investor feedback: update your model', 'Traction and economics', $b$After the investor's review of your models at the Saturday webinar:
1. The 3 most important things they said about your numbers.
2. What you agree with, and what you disagree with and why.
3. Your updated model (link) with every change marked.
4. How the changes affect your CAC, margin, runway and forecast.$b$),

    (7, 'Your moat: why you win and keep winning', 'Market', $b$Following the "what's your moat" webinar:
1. Write your moat in one sentence. What is hard for someone else to copy: network effects, switching costs, data, brand, cost advantage, exclusive access, speed, something else?
2. The evidence you have today that it is real (a number, a customer, a contract), not just a plan.
3. A competitor with 10 times your money starts tomorrow: what happens, and why do you still win?
4. How the moat gets stronger every month you operate.$b$),

    (8, 'Cap table and raise plan', 'The ask', $b$From the fundraising and "when to raise" classes:
1. Your cap table today: who owns what, including any option pool.
2. How much you want to raise, and why that amount: the months of runway it buys and the milestones it gets you to.
3. What you will use the money for, in percentages.
4. A SAFE or priced round: which one, with what valuation cap or valuation, and the cap table after the raise showing dilution.
5. Whether now is the right time to raise at all. If not, what you must show first.$b$),

    (8, 'Legal basics checklist', 'Team', $b$Tick off what is done and say when the rest will be:
1. Is your company registered (CAC)? Name and number, or the date you will do it.
2. Is your founder agreement signed by every founder, with vesting?
3. Do founders and anyone who built anything assign their work to the company in writing?
4. Do you have the names and basics of your tax and bank setup?
5. The one legal risk that worries you most and what you will do about it.$b$),

    (9, 'Traction update: show your progress', 'Traction and economics', $b$Prepare to show the cohort what you have done, in 2 minutes.

Hand in:
1. Three numbers that show progress (users, revenue, paying customers, sign-ups, whatever matters most for you), each with last month and this month.
2. What you did this month to move them, and which single thing worked best.
3. What failed, and what you learned.
4. Your goal for the next 2 weeks, as a number.

YC standard: growth is what counts. A small number that doubles every month beats a big number that is flat.$b$),

    (10, 'Pitch deck v1: 10 slides', 'The ask', $b$Build your first full pitch deck, with one slide for each:
1. Title and one-line description.
2. Problem, with the evidence from your interviews.
3. Solution and how it works.
4. Why now.
5. Market size (TAM, SAM, SOM).
6. Competition and your difference.
7. Business model and unit economics.
8. Traction, with your real numbers.
9. Team: why you are the right people.
10. The ask: how much, and what it gets you to.

Use big text, one idea a slide, and your own numbers. Hand in a link to the deck.$b$),

    (11, 'Final deck and 3-minute pitch video', 'The ask', $b$Selection day: the best 10 pitch to a panel of 4 investors and 1 founder.
1. Your final deck, improved from the teardown feedback (link).
2. A video of you giving the pitch in under 3 minutes (link). One take is fine; clear sound matters more than polish.
3. A one-paragraph summary of your startup for the panel.$b$),

    (12, 'Rehearsal: investor questions and your answers', 'The ask', $b$Before the Grand Pitch:
1. Write the 10 hardest questions an investor could ask you about your startup, and your answer to each in two sentences.
2. What you changed in the pitch after rehearsal, and why.
3. Your final deck (link), and the number you want everyone to remember.$b$)

  ) AS a(week_no, title, section, brief) LOOP
    SELECT id INTO v_week FROM weeks WHERE cohort_id = v_cohort AND week_number = r.week_no;
    IF v_week IS NULL THEN
      RAISE NOTICE 'Week % was not found in Cohort 1, so "%" was skipped. Run the timetable file first.', r.week_no, r.title;
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM assignments WHERE week_id = v_week AND title = r.title) THEN
      INSERT INTO assignments (week_id, title, brief, pitch_section) VALUES (v_week, r.title, r.brief, r.section);
      v_added := v_added + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'Added % assignments to Cohort 1.', v_added;
END $$;

-- Check afterwards (expect 18 rows):
-- SELECT w.week_number, a.title, a.pitch_section
-- FROM assignments a JOIN weeks w ON w.id = a.week_id
-- WHERE w.cohort_id = (SELECT id FROM cohorts WHERE lower(trim(name)) = 'cohort 1' AND kind = 'program' LIMIT 1)
-- ORDER BY w.week_number, a.created_at;
