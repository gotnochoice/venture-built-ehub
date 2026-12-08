// Video lessons: a lesson is an assignment with a video, questions and a summary. This file holds the rules that are
// shared by the assignment, week and submission endpoints: checking what an admin builds, hiding the answers from
// students, and marking what a student hands in. Needs database/migrations/club_class_v1.sql.

const { hasColumns } = require('./schemaCheck');
const { judge } = require('./cohortob');

const MAX_QUESTIONS = 10;
// The Club learning path, in order: from knowing nothing to being ready to pitch.
const PATH_STAGES = [
  ['ideation', 'Ideation'], ['problem', 'Problem'], ['solution', 'Solution'], ['validation', 'Validation'], ['market', 'Market and basics'], ['pitching', 'Pitching and storytelling'],
];

async function ready(pool) {
  return (await hasColumns(pool, 'assignments', ['kind', 'video_url', 'questions', 'min_words', 'pass_mark', 'auto_mark', 'opens_at', 'due_at']))
    && (await hasColumns(pool, 'submissions', ['answers', 'score', 'is_late', 'auto_marked', 'attempts']))
    && (await hasColumns(pool, 'lesson_opens', ['user_id', 'assignment_id']));
}

function httpsLink(v) {
  try { const u = new URL(String(v || '').trim()); if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString(); } catch (e) { /* fall through */ }
  return null;
}

// What an admin builds: checked and tidied. Returns {fields} or {error}.
function cleanLesson(body) {
  const b = body || {};
  const video = httpsLink(b.videoUrl);
  if (!video) return { error: 'Add the video link (it must start with http:// or https://).' };
  const raw = Array.isArray(b.questions) ? b.questions : [];
  if (raw.length > MAX_QUESTIONS) return { error: `Use at most ${MAX_QUESTIONS} questions.` };
  const questions = [];
  for (let i = 0; i < raw.length; i++) {
    const q = raw[i] || {}, text = String(q.text || '').trim().slice(0, 300);
    if (text.length < 3) return { error: `Question ${i + 1} needs some text.` };
    if (q.type === 'choice') {
      const options = (Array.isArray(q.options) ? q.options : []).map(o => String(o || '').trim().slice(0, 140)).filter(Boolean);
      if (options.length < 2 || options.length > 6) return { error: `Question ${i + 1}: give 2 to 6 choices.` };
      const correct = Number(q.correct);
      if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) return { error: `Question ${i + 1}: pick the right answer.` };
      const explain = String(q.explain || '').trim().slice(0, 400);
      questions.push({ id: 'q' + (i + 1), type: 'choice', text, options, correct, ...(explain ? { explain } : {}) });
    } else if (q.type === 'written') {
      const minWords = Math.max(3, Math.min(200, Number(q.minWords) || 8));
      questions.push({ id: 'q' + (i + 1), type: 'written', text, minWords });
    } else return { error: `Question ${i + 1}: pick multiple choice or written.` };
  }
  const minWords = Math.max(20, Math.min(400, Number(b.minWords) || 60));
  const passMark = Math.max(0, Math.min(100, b.passMark === undefined || b.passMark === '' ? 60 : Number(b.passMark)));
  const watch = b.watchMinutes === undefined || b.watchMinutes === '' || b.watchMinutes === null ? null : Math.max(0, Math.min(600, Math.round(Number(b.watchMinutes) || 0)));
  const when = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? undefined : d.toISOString(); };
  const opensAt = when(b.opensAt), dueAt = when(b.dueAt);
  if (opensAt === undefined || dueAt === undefined) return { error: 'The opening or due date is not a valid date.' };
  if (opensAt && dueAt && new Date(dueAt) <= new Date(opensAt)) return { error: 'The due date has to be after the opening date.' };
  return { fields: { kind: 'lesson', video_url: video, watch_minutes: watch || null, questions: JSON.stringify(questions), min_words: minWords, pass_mark: passMark, auto_mark: b.autoMark !== false, opens_at: opensAt, due_at: dueAt } };
}

// What a student may see: never the right answers, and nothing at all of a lesson that has not opened yet.
function publicAssignment(row, { admin = false } = {}) {
  if (!row || row.kind !== 'lesson') return row;
  const out = { ...row };
  const qs = Array.isArray(row.questions) ? row.questions : [];
  out.questions = admin ? qs : qs.map(({ correct, explain, ...rest }) => rest);
  if (!admin && row.opens_at && new Date(row.opens_at).getTime() > Date.now()) { out.locked = true; out.video_url = null; out.questions = []; }
  return out;
}

// After they answer, a student sees how they did on every multiple-choice question: their pick, the right answer and why.
function review(lesson, answers) {
  const qs = Array.isArray(lesson && lesson.questions) ? lesson.questions : [];
  const a = answers && typeof answers === 'object' ? answers : {};
  return qs.filter(q => q.type === 'choice').map(q => ({ id: q.id, picked: Number.isInteger(a[q.id]) ? a[q.id] : null, right: q.correct, ok: a[q.id] === q.correct, why: q.explain || null }));
}

const wordCount = (t) => String(t || '').split(/\s+/).filter(w => /[a-z0-9]/i.test(w)).length;

// Marks what a student handed in. Returns {problems:[{id,message}]} when something is missing or too thin,
// {wrong:[ids], score} when too many multiple-choice answers are wrong, or {ok:true, score, content} when it is good.
function mark(lesson, payload) {
  const qs = Array.isArray(lesson.questions) ? lesson.questions : [];
  const answers = (payload && payload.answers && typeof payload.answers === 'object') ? payload.answers : {};
  const summary = String((payload && payload.summary) || '').trim();
  const problems = [];
  qs.forEach(q => {
    const a = answers[q.id];
    if (q.type === 'choice') { if (!Number.isInteger(a) || a < 0 || a >= q.options.length) problems.push({ id: q.id, message: 'Pick an answer.' }); }
    else if (judge(a, 12, q.minWords || 8) !== 'ok') problems.push({ id: q.id, message: `Answer in your own words (at least ${q.minWords || 8} words).` });
  });
  const need = lesson.min_words || 60;
  const sw = wordCount(summary);
  if (sw < need) problems.push({ id: 'summary', message: `Your summary has ${sw} words. Write at least ${need}.` });
  else if (judge(summary, 40, need) !== 'ok') problems.push({ id: 'summary', message: 'Write the summary in your own words, about what the video taught you.' });
  else {
    // A summary that only repeats the lesson's own title and brief is not a summary.
    const ref = new Set(`${lesson.title || ''} ${lesson.brief || ''}`.toLowerCase().split(/\W+/).filter(w => w.length > 3));
    const mine = summary.toLowerCase().split(/\W+/).filter(w => w.length > 3);
    if (ref.size && mine.length && mine.filter(w => ref.has(w)).length / mine.length > 0.6) problems.push({ id: 'summary', message: 'This reads like the lesson title. Say what you learned from the video.' });
  }
  if (problems.length) return { problems };
  const choices = qs.filter(q => q.type === 'choice');
  const wrong = choices.filter(q => answers[q.id] !== q.correct).map(q => q.id);
  const score = choices.length ? Math.round(((choices.length - wrong.length) / choices.length) * 100) : 100;
  if (choices.length && score < (lesson.pass_mark === null || lesson.pass_mark === undefined ? 60 : lesson.pass_mark)) return { wrong, score };
  const lines = qs.map((q, i) => `${i + 1}. ${q.text}\n   ${q.type === 'choice' ? `${q.options[answers[q.id]]} ${answers[q.id] === q.correct ? '(correct)' : '(not the expected answer)'}` : String(answers[q.id]).trim()}`);
  return { ok: true, score, content: `VIDEO LESSON: ${lesson.title || ''}\n\nSUMMARY\n${summary}\n\nANSWERS\n${lines.join('\n')}`, summary, answers };
}

module.exports = { ready, cleanLesson, publicAssignment, mark, wordCount, review, PATH_STAGES };
