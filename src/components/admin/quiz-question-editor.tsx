'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { moveQuizItem, newAnswer, toStudentQuestion, validateQuestion, type QuestionDraft, type QuestionType, type QuizErrors } from '@/lib/quiz-editor';
import { QuizAnswerEditor } from './quiz-answer-editor';
import { QuizQuestionPreview } from './quiz-question-preview';

export function QuizQuestionEditor({ initial, onSave, onClose }: {
  initial: QuestionDraft;
  onSave: (draft: QuestionDraft, publish: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<QuizErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploads, setUploads] = useState<Record<string,boolean>>({});
  const [preview, setPreview] = useState(false);
  const [pendingAction, setPendingAction] = useState<null | (()=>void)>(null);
  const busy = useRef(false);
  const leaving = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const dirty = JSON.stringify(draft)!==JSON.stringify(initial);
  const uploading = Object.values(uploads).some(Boolean);
  const readiness = validateQuestion(draft,true);
  const included = draft.answers.filter(a=>a.is_active);
  useEffect(()=>{heading.current?.focus();},[preview]);

  useEffect(()=>{
    if (!dirty && !uploading && !saving) return;
    const unload = (e: BeforeUnloadEvent) => {if(!leaving.current){e.preventDefault();e.returnValue='';}};
    const link = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement) || a.target==='_blank' || a.download || a.href===window.location.href) return;
      e.preventDefault(); e.stopPropagation();
      if (!busy.current) setPendingAction(()=>()=>{leaving.current=true;window.location.assign(a.href);});
    };
    // Navigation API cancels history traversal before the URL changes where
    // supported. Other browsers retain the native document-unload warning.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const traverse = (event: Event) => {
      const e = event as Event & { navigationType?: string };
      if(e.navigationType==='traverse' && e.cancelable && (busy.current || !window.confirm('Discard unsaved question changes? Cancel to keep editing.'))) e.preventDefault();
    };
    window.addEventListener('beforeunload',unload);
    document.addEventListener('click',link,true);
    navigation?.addEventListener('navigate',traverse);
    return ()=>{window.removeEventListener('beforeunload',unload);document.removeEventListener('click',link,true);navigation?.removeEventListener('navigate',traverse);};
  },[dirty,uploading,saving]);

  function requestClose() {
    if (busy.current) return;
    if (dirty || uploading) setPendingAction(()=>onClose); else onClose();
  }
  function changeType(type: QuestionType) {
    if (type===draft.question_type) return;
    const change = ()=>{setDraft(d=>({...d,question_type:type,answers:[]}));setErrors({});setUploads({});};
    if (draft.answers.length) setPendingAction(()=>change); else change();
  }
  function showErrors(next: QuizErrors) {
    setErrors(next);
    requestAnimationFrame(()=>{
      const target = root.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-answer-error="true"]');
      target?.focus(); target?.scrollIntoView({block:'center',behavior:'smooth'});
    });
  }
  async function save(publish: boolean) {
    if (busy.current || uploading) return;
    const next = validateQuestion(draft,publish);
    if (Object.keys(next).length) {showErrors(next);return;}
    busy.current=true; setSaving(true);setError('');setErrors({});
    try {await onSave(draft,publish);} catch(e) {
      setError(e instanceof Error ? e.message : 'Could not save. Your changes are still here; please try again.');
    } finally {busy.current=false;setSaving(false);}
  }
  function addAnswer() {
    const a = newAnswer(); setDraft(d=>({...d,answers:[...d.answers,a]}));
    requestAnimationFrame(()=>document.getElementById(`${a.key}-${draft.question_type==='text_choice'?'option_text':'label'}`)?.focus());
  }
  const discardDialog = <Modal open={Boolean(pendingAction)} onClose={()=>setPendingAction(null)} title="Discard unsaved changes?">
    <p className="mb-4 text-sm text-gray-600">Your changes have not been saved. Changing format also removes the current answer cards. Keep editing to retain your work.</p>
    <div className="flex gap-2"><Button type="button" variant="secondary" onClick={()=>setPendingAction(null)}>Keep editing</Button><Button type="button" onClick={()=>{const action=pendingAction;setPendingAction(null);action?.();}}>Discard changes</Button></div>
  </Modal>;
  if (preview) return <><QuizQuestionPreview question={toStudentQuestion(draft)} onClose={()=>setPreview(false)} />{discardDialog}</>;
  return <div ref={root} className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h4 ref={heading} tabIndex={-1} className="text-xl font-bold text-wfd-charcoal outline-none">{initial.id?'Edit question':'Add question'}</h4>
        <p className="mt-1 text-sm text-gray-500">{initial.is_active?'Students see the saved version until you save these changes.':'Build the complete question here, then save a draft or publish.'}</p></div>
      <Button type="button" variant="secondary" disabled={saving} onClick={requestClose}>Back to questions</Button>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-wfd-crimson">{error}</p>}
    <fieldset disabled={saving} className="space-y-6">
      <div className="rounded-xl border border-gray-200 p-4 sm:p-5">
        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500">1 · Question format</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([['photo_grid','Photo question','Students select images showing policy violations.'],['text_choice','Text question','Students select every correct text answer.']] as const).map(([type,title,note])=>
            <button type="button" key={type} aria-pressed={draft.question_type===type} onClick={()=>changeType(type)} disabled={uploading}
              className={`rounded-lg border-2 p-4 text-left ${draft.question_type===type?'border-wfd-crimson bg-wfd-crimson/5':'border-gray-200'}`}>
              <span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-gray-500">{note}</span>
            </button>)}
        </div>
      </div>
      <div className="space-y-4 rounded-xl border border-gray-200 p-4 sm:p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">2 · Teaching & question</p>
        <Input id="quiz-title" label="Question title" placeholder="e.g. Uniform & Appearance" value={draft.title} error={errors.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))} />
        {([['rule_text','Teaching content','What students read before they answer.'],['instruction','Question wording','Tell students what they should select.']] as const).map(([field,label,help])=><div key={field}>
          <label htmlFor={`quiz-${field}`} className="block text-sm font-medium text-gray-700">{label}</label><p id={`quiz-${field}-help`} className="mb-2 text-xs text-gray-500">{help}</p>
          <textarea id={`quiz-${field}`} rows={field==='rule_text'?4:2} value={draft[field]} aria-invalid={Boolean(errors[field])}
            aria-describedby={`quiz-${field}-help${errors[field]?` quiz-${field}-error`:''}`}
            className={`w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-wfd-crimson ${errors[field]?'border-wfd-crimson':'border-gray-300'}`}
            onChange={e=>setDraft(d=>({...d,[field]:e.target.value}))} />
          {errors[field] && <p id={`quiz-${field}-error`} className="text-sm text-wfd-crimson">{errors[field]}</p>}
        </div>)}
      </div>
      <div className="space-y-4">
        <div><h4 className="font-bold text-wfd-charcoal">3 · Answers & feedback</h4>
          <p className="mt-1 text-sm text-gray-500">{draft.question_type==='photo_grid'?'Include 4–6 photos. Mark every image showing a policy violation as a correct selection.':'Include at least 2 answers. Mark every answer students should select as a correct selection.'} Students must select all correct answers.</p>
        </div>
        {errors.answers && <p role="alert" tabIndex={-1} data-answer-error="true" className="rounded-lg bg-red-50 p-3 text-sm text-wfd-crimson">{errors.answers}</p>}
        {draft.answers.map((a,i)=><QuizAnswerEditor key={a.key} answer={a} index={i} count={draft.answers.length} type={draft.question_type} errors={errors}
          onChange={answer=>setDraft(d=>({...d,answers:d.answers.map(item=>item.key===answer.key?answer:item)}))}
          onUploading={pending=>setUploads(u=>({...u,[a.key]:pending}))}
          onMove={direction=>setDraft(d=>({...d,answers:moveQuizItem(d.answers,i,direction)}))}
          onRemove={()=>{setDraft(d=>({...d,answers:d.answers.filter(item=>item.key!==a.key)}));requestAnimationFrame(()=>document.getElementById('quiz-add-answer')?.focus());}} />)}
        {!draft.answers.length && <div className="rounded-xl border-2 border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">Add your first answer below. You can finish this question later by saving a draft.</div>}
        <Button id="quiz-add-answer" type="button" variant="secondary" onClick={addAnswer}>+ Add {draft.question_type==='photo_grid'?'photo':'answer'}</Button>
      </div>
    </fieldset>
    <div className="sticky bottom-0 z-10 space-y-3 rounded-xl border border-gray-200 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
      <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold">{included.length} included · {included.filter(a=>a.is_non_compliant).length} correct selections</span>
        <span className={Object.keys(readiness).length?'text-gray-500':'font-semibold text-wfd-sage'}>{Object.keys(readiness).length?`${Object.keys(readiness).length} item(s) to finish before publishing`:'Ready to publish'}</span></div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" disabled={saving||uploading} onClick={()=>{if(Object.keys(readiness).length){showErrors(readiness);return;}setPreview(true);}}>Preview as student</Button>
        <div className="flex-1" />
        <span className="text-xs text-gray-500" role="status">{saving?'Saving…':uploading?'Uploading…':dirty?'Unsaved changes':initial.is_active?'Published':'Draft'}</span>
        <Button type="button" variant="secondary" disabled={saving} onClick={requestClose}>Cancel</Button>
        {!initial.is_active && <Button type="button" variant="secondary" disabled={saving||uploading} onClick={()=>void save(false)}>Save draft</Button>}
        <Button type="button" loading={saving} disabled={uploading} onClick={()=>void save(true)}>{initial.is_active?'Save changes':'Save & publish'}</Button>
      </div>
    </div>
    {discardDialog}
  </div>;
}
