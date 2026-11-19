'use client';

import { QuizPhotoCard } from './quiz-photo-card';
import type { ComplianceRule } from './quiz-feedback-panel';

export function QuizTeachingContent({ question }: { question: ComplianceRule }) {
  return <div className="rounded-xl border border-gray-200 bg-gray-50 p-5">
    <h3 className="mb-3 text-xl font-bold text-wfd-charcoal">{question.title}</h3>
    <p className="whitespace-pre-wrap leading-relaxed text-gray-700">{question.rule}</p>
  </div>;
}

export function QuizAnswerOptions({ question, selected, failedIds, onToggle, onImageError }: {
  question: ComplianceRule;
  selected: Set<string>;
  failedIds: Set<string>;
  onToggle: (id: string) => void;
  onImageError: (id: string) => void;
}) {
  const text = question.questionType === 'text_choice';
  return <>
    <div className="mb-5">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-wfd-crimson">{question.title}</p>
      <h3 className="text-lg font-bold text-wfd-charcoal">{question.instruction}</h3>
      <p className="mt-1 text-sm text-gray-500">{text ? 'Select every answer option that applies.' : 'Visually inspect each photo. Tap every photo that shows a policy violation.'}</p>
    </div>
    <div className={`grid gap-3 ${text ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
      {question.photos.map((a, i) => text ? <button key={a.id} type="button" aria-pressed={selected.has(a.id)} onClick={() => onToggle(a.id)}
        className={`rounded-xl border-2 bg-white p-4 text-left shadow-sm transition-all ${selected.has(a.id) ? 'border-wfd-crimson ring-2 ring-wfd-crimson/20' : 'border-gray-200 hover:border-gray-300'}`}>
        <span className="flex items-start gap-3"><span aria-hidden="true" className="font-bold text-wfd-crimson">{selected.has(a.id) ? '☑' : '☐'}</span>
          <span className="text-sm font-semibold text-wfd-charcoal">{a.optionText ?? a.label}</span></span>
      </button> : <QuizPhotoCard key={a.id} imageUrl={a.imageUrl ?? ''} label={a.label} reason={a.reason}
        selectionLabel={`Photo answer ${i + 1}`} isSelected={selected.has(a.id)} disabled={failedIds.has(a.id)} mode="selection"
        onToggle={() => onToggle(a.id)} onImageError={() => onImageError(a.id)} />)}
    </div>
    {!text && failedIds.size > 0 && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">One or more quiz photos could not load. Refresh or replace the unavailable images before submitting.</p>}
  </>;
}
