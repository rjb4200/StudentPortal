import { z } from 'zod';
import type { ComplianceRule } from '@/components/onboarding/quiz-feedback-panel';

const answerSchema = z.object({
  id: z.string(), label: z.string(), image_url: z.string().nullable(),
  option_text: z.string().nullable(), reason: z.string(),
  is_non_compliant: z.boolean(), is_active: z.boolean(), sort_order: z.number(),
});
const questionSchema = z.object({
  id: z.string(), title: z.string(), rule_text: z.string(), instruction: z.string(),
  question_type: z.enum(['photo_grid', 'text_choice']), is_active: z.boolean(),
  sort_order: z.number(), answers: z.array(answerSchema),
});

export type QuizQuestion = z.infer<typeof questionSchema>;
export type QuestionType = QuizQuestion['question_type'];
export type AnswerDraft = Omit<QuizQuestion['answers'][number], 'id' | 'sort_order'> & {
  id: string | null;
  key: string;
};
export type QuestionDraft = Omit<QuizQuestion, 'id' | 'sort_order' | 'answers'> & {
  id: string | null;
  answers: AnswerDraft[];
};
export type QuizErrors = Record<string, string>;

export function parseQuizConfiguration(data: unknown): QuizQuestion[] {
  const result = z.array(questionSchema).safeParse(data);
  if (!result.success) throw new Error('Quiz configuration could not be read. Please reload or contact administration.');
  return result.data.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map(q => ({ ...q, answers: q.answers.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)) }));
}

export function newAnswer(): AnswerDraft {
  return { id: null, key: crypto.randomUUID(), label: '', image_url: '', option_text: '',
    reason: '', is_non_compliant: false, is_active: true };
}

export function questionDraft(question?: QuizQuestion, duplicate = false): QuestionDraft {
  if (!question) return { id: null, title: '', rule_text: '', instruction: '',
    question_type: 'photo_grid', is_active: false, answers: [] };
  return {
    id: duplicate ? null : question.id,
    title: question.title + (duplicate ? ' (copy)' : ''), rule_text: question.rule_text,
    instruction: question.instruction, question_type: question.question_type,
    is_active: duplicate ? false : question.is_active,
    answers: question.answers.map(a => ({
      id: duplicate ? null : a.id, key: duplicate ? crypto.randomUUID() : a.id,
      label: a.label, image_url: a.image_url, option_text: a.option_text ?? a.label,
      reason: a.reason, is_non_compliant: a.is_non_compliant, is_active: a.is_active,
    })),
  };
}

export function validateQuestion(draft: QuestionDraft, publish: boolean): QuizErrors {
  const errors: QuizErrors = {};
  if (!draft.title.trim()) errors.title = 'Give this question a title.';
  if (publish && !draft.rule_text.trim()) errors.rule_text = 'Add the teaching content students read first.';
  if (publish && !draft.instruction.trim()) errors.instruction = 'Add the question students will answer.';
  draft.answers.forEach(a => {
    if (draft.question_type === 'text_choice') {
      if (!a.option_text?.trim()) errors[`${a.key}-option_text`] = 'Enter answer text or remove this answer.';
    } else {
      if (!a.label.trim()) errors[`${a.key}-label`] = 'Add a photo label for answer review.';
      if (!a.image_url?.trim()) errors[`${a.key}-image_url`] = 'Upload an image or enter its URL.';
    }
    if (publish && !a.reason.trim()) errors[`${a.key}-reason`] = 'Explain this answer for student feedback.';
  });
  const included = draft.answers.filter(a => a.is_active);
  if (publish) {
    if (draft.question_type === 'photo_grid' && (included.length < 4 || included.length > 6)) {
      errors.answers = 'Include 4–6 photo answers to publish.';
    } else if (draft.question_type === 'text_choice' && included.length < 2) {
      errors.answers = 'Include at least 2 text answers to publish.';
    } else if (!included.some(a => a.is_non_compliant)) {
      errors.answers = 'Mark at least one included answer as a correct selection.';
    }
  }
  return errors;
}

export function questionPayload(draft: QuestionDraft, publish: boolean) {
  return {
    id: draft.id, title: draft.title.trim(), rule_text: draft.rule_text.trim(),
    instruction: draft.instruction.trim(), question_type: draft.question_type, is_active: publish,
    answers: draft.answers.map(a => ({
      id: a.id, label: a.label.trim(), image_url: a.image_url?.trim() || null,
      option_text: a.option_text?.trim() || null, reason: a.reason.trim(),
      is_active: a.is_active, is_non_compliant: a.is_non_compliant,
    })),
  };
}

export function moveQuizItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function toStudentQuestion(draft: QuestionDraft): ComplianceRule {
  return {
    id: draft.id ?? 'preview', title: draft.title, rule: draft.rule_text,
    instruction: draft.instruction, questionType: draft.question_type,
    photos: draft.answers.filter(a => a.is_active).map(a => ({
      id: a.id ?? a.key, label: a.label, imageUrl: a.image_url,
      optionText: a.option_text, nonCompliant: a.is_non_compliant, reason: a.reason,
    })),
  };
}

export function studentQuizSnapshot(questions: QuizQuestion[]): ComplianceRule[] {
  return questions.filter(q => q.is_active).map(q => toStudentQuestion(questionDraft(q)))
    .filter(q => {
      const count = q.photos.length;
      return (q.questionType === 'text_choice' ? count >= 2 : count >= 4 && count <= 6)
        && q.photos.some(a => a.nonCompliant);
    });
}

export function evaluateQuizAnswer(question: ComplianceRule, selected: Set<string>) {
  const correctIds = new Set(question.photos.filter(a => a.nonCompliant).map(a => a.id));
  const categories = {
    correct: [...correctIds].filter(id => selected.has(id)),
    missed: [...correctIds].filter(id => !selected.has(id)),
    incorrect: [...selected].filter(id => !correctIds.has(id)),
  };
  return { passed: categories.missed.length === 0 && categories.incorrect.length === 0, categories };
}
