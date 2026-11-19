'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { QuizAnswerOptions, QuizTeachingContent } from '@/components/onboarding/quiz-answer-options';
import { FeedbackPanel, type ComplianceRule } from '@/components/onboarding/quiz-feedback-panel';
import { evaluateQuizAnswer } from '@/lib/quiz-editor';

// Local presentation only: deliberately has no Supabase client or student APIs.
export function QuizQuestionPreview({ question, onClose }: { question: ComplianceRule; onClose: () => void }) {
  const [mode, setMode] = useState<'teaching'|'question'|'feedback'|'success'>('teaching');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{ heading.current?.focus(); },[mode]);
  const reset = () => { setSelected(new Set()); setMode('teaching'); };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h4 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">Student preview</h4>
        <p className="text-sm text-gray-500">Unsaved content · practice only · no student activity is recorded</p></div>
      <div className="flex gap-2"><Button type="button" variant="secondary" onClick={reset}>Restart preview</Button><Button type="button" onClick={onClose}>Back to editing</Button></div>
    </div>
    {mode==='teaching' && <><QuizTeachingContent question={question} /><Button type="button" onClick={()=>setMode('question')}>Next question</Button></>}
    {mode==='question' && <>
      <QuizAnswerOptions question={question} selected={selected} failedIds={failed}
        onToggle={id=>setSelected(prev=>{const next=new Set(prev); next.has(id)?next.delete(id):next.add(id); return next;})}
        onImageError={id=>{ setFailed(prev=>new Set(prev).add(id)); setSelected(prev=>{const next=new Set(prev);next.delete(id);return next;}); }} />
      <div className="flex gap-3"><Button type="button" variant="secondary" onClick={reset}>Review teaching content</Button>
        <Button type="button" disabled={failed.size>0} onClick={()=>setMode(evaluateQuizAnswer(question,selected).passed?'success':'feedback')}>Submit selection</Button></div>
    </>}
    {mode==='feedback' && <FeedbackPanel photos={question.photos} questionType={question.questionType} attempts={0}
      categories={evaluateQuizAnswer(question,selected).categories} onReviewRule={reset} onRetry={()=>{setSelected(new Set());setMode('question');}} />}
    {mode==='success' && <div className="rounded-xl bg-wfd-sage/10 p-6 text-center"><h5 className="text-xl font-bold text-wfd-sage">Correct!</h5><p className="mt-2 text-sm text-gray-600">All correct selections identified. Preview complete.</p></div>}
  </div>;
}
