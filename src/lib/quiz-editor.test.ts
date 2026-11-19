import { describe, expect, it } from 'vitest';
import { evaluateQuizAnswer, moveQuizItem, newAnswer, parseQuizConfiguration, questionDraft, questionPayload, studentQuizSnapshot, toStudentQuestion, validateQuestion, type QuestionDraft, type QuizQuestion } from './quiz-editor';

function draft(type: QuestionDraft['question_type'] = 'text_choice', count = 2): QuestionDraft {
  return { ...questionDraft(), title: 'Policy', rule_text: 'Teaching', instruction: 'Select all violations', question_type: type,
    answers: Array.from({ length: count }, (_, i) => ({ ...newAnswer(), label: `Photo ${i}`, image_url: 'https://example.com/photo.png',
      option_text: `Answer ${i}`, reason: 'Because', is_non_compliant: i === 0 })) };
}
function saved(d: QuestionDraft, id = 'question'): QuizQuestion {
  return { ...d, id, sort_order: 10, answers: d.answers.map((a, i) => ({ ...a, id: `${id}-answer-${i}`, sort_order: (i+1)*10 })) };
}

describe('complete question drafts', () => {
  it('allows title-only drafts, but provides actionable publication requirements', () => {
    const d = { ...questionDraft(), title:'Work in progress' };
    expect(validateQuestion(d, false)).toEqual({});
    expect(validateQuestion(d, true)).toMatchObject({ rule_text: expect.any(String), instruction: expect.any(String), answers: expect.any(String) });
  });
  it('validates every retained answer, including excluded answers, before saving', () => {
    const d = draft(); d.answers[1].option_text = ''; d.answers[1].is_active = false;
    expect(validateQuestion(d, false)[`${d.answers[1].key}-option_text`]).toBeTruthy();
  });
  it('keeps draft explanation optional but requires it for publication', () => {
    const d = draft(); d.answers[1].reason = '';
    expect(validateQuestion(d, false)).toEqual({});
    expect(validateQuestion(d, true)[`${d.answers[1].key}-reason`]).toBeTruthy();
  });
  it.each([3,7])('rejects %i included photo answers', count => {
    expect(validateQuestion(draft('photo_grid', count), true).answers).toBeTruthy();
  });
  it.each([4,6])('accepts %i included photo answers', count => {
    expect(validateQuestion(draft('photo_grid', count), true)).toEqual({});
  });
  it('counts only included answers and requires an included correct selection', () => {
    const d = draft('text_choice', 3); d.answers[0].is_active = false;
    expect(validateQuestion(d, true).answers).toContain('correct selection');
    d.answers[1].is_non_compliant = true;
    expect(validateQuestion(d, true)).toEqual({});
    d.answers[2].is_active = false;
    expect(validateQuestion(d, true).answers).toContain('at least 2');
  });
  it('preserves saved identities/excluded answers and serializes the displayed answer order', () => {
    const q = saved(draft()); q.answers[1].is_active = false;
    const d = questionDraft(q); d.answers = moveQuizItem(d.answers, 1, -1);
    const payload = questionPayload(d, false);
    expect(payload.answers.map(a=>a.id)).toEqual([q.answers[1].id, q.answers[0].id]);
    expect(payload.answers[0].is_active).toBe(false);
    expect(q.answers[0].id).toBe('question-answer-0');
  });
  it('duplicates content without retaining database identities or published state', () => {
    const q = saved({ ...draft(), is_active:true });
    const copy = questionDraft(q, true);
    expect(copy.id).toBeNull(); expect(copy.is_active).toBe(false);
    expect(copy.answers.every(a=>a.id===null)).toBe(true);
    expect(toStudentQuestion(copy).photos[0].reason).toBe('Because');
  });
});

describe('student snapshots and grading', () => {
  it('loads mixed formats in parent/answer order and excludes drafts and excluded answers', () => {
    const photo = saved({...draft('photo_grid',4), is_active:true}, 'photo'); photo.sort_order=20;
    const text = saved({...draft(), is_active:true}, 'text'); text.answers.reverse();
    const snapshot = studentQuizSnapshot(parseQuizConfiguration([photo,text,saved(draft(),'draft')]));
    expect(snapshot.map(q=>q.id)).toEqual(['text','photo']);
    expect(snapshot[0].photos.map(a=>a.id)).toEqual(['text-answer-0','text-answer-1']);
    text.answers[0].option_text='Changed after load';
    expect(snapshot[0].photos[1].optionText).toBe('Answer 1');
  });
  it('excludes invalid published questions and fails malformed RPC responses clearly', () => {
    expect(studentQuizSnapshot([saved({...draft('photo_grid',3),is_active:true})])).toEqual([]);
    expect(()=>parseQuizConfiguration({})).toThrow('could not be read');
  });
  it.each(['photo_grid','text_choice'] as const)('grades exact selections and feedback for %s', type => {
    const q = toStudentQuestion(draft(type,4)); q.photos[2].nonCompliant=true;
    expect(evaluateQuizAnswer(q,new Set([q.photos[0].id,q.photos[2].id])).passed).toBe(true);
    const result = evaluateQuizAnswer(q,new Set([q.photos[0].id,q.photos[1].id]));
    expect(result.passed).toBe(false);
    expect(result.categories).toEqual({ correct:[q.photos[0].id], missed:[q.photos[2].id], incorrect:[q.photos[1].id] });
  });
});
