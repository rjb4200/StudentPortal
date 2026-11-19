'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { createClient } from '@/lib/supabase/client';
import { moveQuizItem, parseQuizConfiguration, questionDraft, questionPayload, validateQuestion, type QuestionDraft, type QuizQuestion } from '@/lib/quiz-editor';
import { QuizQuestionEditor } from './quiz-question-editor';

export function QuizConfig() {
  const [questions,setQuestions] = useState<QuizQuestion[]>([]);
  const [persisted,setPersisted] = useState<QuizQuestion[]>([]);
  const [editing,setEditing] = useState<QuestionDraft|null>(null);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [pending,setPending] = useState<null | { title:string; body:string; confirm:string; action:()=>void }>(null);
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pendingOrder = questions.map(q=>q.id).join(',')!==persisted.map(q=>q.id).join(',');
  const reload = useCallback(async()=>{
    const {data,error} = await createClient().rpc('get_quiz_configuration');
    if(error) throw new Error(error.message);
    const next = parseQuizConfiguration(data);
    setQuestions(next);setPersisted(next);
  },[]);
  useEffect(()=>{let active=true; void reload().catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[reload]);
  useEffect(()=>{if(!editing&&!loading)heading.current?.focus();},[editing,loading]);
  useEffect(()=>{
    if(!pendingOrder)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    const link=(e:MouseEvent)=>{
      const a=(e.target as Element).closest?.('a[href]');
      if(a instanceof HTMLAnchorElement&&a.target!=='_blank'&&a.href!==location.href&&!confirm('Discard unsaved question order? Cancel to keep editing.')){e.preventDefault();e.stopPropagation();}
    };
    window.addEventListener('beforeunload',warn);document.addEventListener('click',link,true);
    return()=>{window.removeEventListener('beforeunload',warn);document.removeEventListener('click',link,true);};
  },[pendingOrder]);

  function guardOrder(action:()=>void) {
    if(busy.current)return;
    if(pendingOrder) setPending({title:'Discard unsaved question order?',body:'Save the new order first, or discard it to continue.',confirm:'Discard order',action:()=>{setQuestions(persisted);action();}});
    else action();
  }
  function open(q?:QuizQuestion,duplicate=false) {
    guardOrder(()=>{setError('');setMessage('');setEditing(questionDraft(q,duplicate));});
  }
  async function save(draft:QuestionDraft,publish:boolean) {
    const {data,error} = await createClient().rpc('save_quiz_question',{p_question:questionPayload(draft,publish)});
    if(error)throw new Error(error.message);
    const [saved] = parseQuizConfiguration([data]);
    const next=[...persisted.filter(q=>q.id!==saved.id),saved].sort((a,b)=>a.sort_order-b.sort_order||a.id.localeCompare(b.id));
    setQuestions(next);setPersisted(next);setEditing(null);
    setMessage(publish?'Question saved and published. Future quiz sessions will use this version.':'Draft saved. This question is hidden from students.');
  }
  async function run(action:()=>Promise<void>,success:string) {
    if(busy.current)return;
    busy.current=true;setSaving(true);setError('');setMessage('');
    try{await action();setMessage(success);}catch(e){setError(e instanceof Error?e.message:'Could not save. Please try again.');}
    finally{busy.current=false;setSaving(false);}
  }
  function hide(q:QuizQuestion) {
    guardOrder(()=>setPending({title:`Hide “${q.title}”?`,body:'Future student quiz sessions will skip this question. You can edit and publish it again later.',confirm:'Hide from students',action:()=>void run(async()=>{
      const {error}=await createClient().rpc('save_quiz_question',{p_question:questionPayload(questionDraft(q),false)});
      if(error)throw new Error(error.message);await reload();
    },'Question is now a draft and hidden from students.')}));
  }
  function remove(q:QuizQuestion) {
    guardOrder(()=>setPending({title:`Delete “${q.title}”?`,body:'This permanently deletes the question and all of its answers.',confirm:'Delete question',action:()=>void run(async()=>{
      const {error}=await createClient().from('quiz_rules').delete().eq('id',q.id);
      if(error)throw new Error(error.message);await reload();
    },'Question deleted.')}));
  }
  return <Card className="p-4 sm:p-6">
    {editing ? <QuizQuestionEditor initial={editing} onSave={save} onClose={()=>setEditing(null)} /> : <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><h3 ref={heading} tabIndex={-1} className="text-lg font-bold text-wfd-charcoal outline-none">Onboarding Quiz</h3>
          <p className="mt-1 text-sm text-gray-500">Create, review, and edit complete questions. Only published questions appear for students.</p></div>
        <Button type="button" disabled={saving||loading} onClick={()=>open()}>+ Add question</Button>
      </div>
      {message&&<p role="status" className="mb-4 rounded-lg bg-wfd-sage/10 p-3 text-sm text-wfd-sage">{message}</p>}
      {error&&<div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-wfd-crimson">{error}<Button type="button" variant="secondary" size="sm" className="ml-2" onClick={()=>guardOrder(()=>void run(reload,'Question library refreshed.'))}>Reload library</Button></div>}
      {loading?<p className="py-6 text-center text-sm text-gray-500">Loading questions…</p>:<div className="space-y-3">
        {questions.map((q,index)=>{
          const included=q.answers.filter(a=>a.is_active);
          const readiness=Object.values(validateQuestion(questionDraft(q),true));
          return <article key={q.id} aria-label={q.title} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-bold text-gray-500">{index+1}</span>
              <div className="min-w-0 flex-1"><h4 className="break-words font-semibold text-wfd-charcoal">{q.title}</h4>
                <p className="mt-1 text-xs text-gray-500">{q.question_type==='photo_grid'?'Photo question':'Text question'} · {included.length} included answers · {included.filter(a=>a.is_non_compliant).length} correct</p>
                {!q.is_active&&<p className="mt-2 text-xs text-gray-500">{readiness[0]??'Ready to publish'}</p>}
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${q.is_active?'bg-wfd-sage/10 text-wfd-sage':'bg-gray-100 text-gray-600'}`}>{q.is_active?'Published':'Draft'}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1"><Button type="button" size="sm" variant="secondary" disabled={saving||index===0} aria-label={`Move ${q.title} up`} onClick={()=>setQuestions(qs=>moveQuizItem(qs,index,-1))}>↑</Button>
                <Button type="button" size="sm" variant="secondary" disabled={saving||index===questions.length-1} aria-label={`Move ${q.title} down`} onClick={()=>setQuestions(qs=>moveQuizItem(qs,index,1))}>↓</Button></div>
              <div className="flex items-center gap-2"><Button type="button" size="sm" disabled={saving} onClick={()=>open(q)}>Edit</Button>
                <details className="relative"><summary className="cursor-pointer rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold">Actions</summary>
                  <div className="absolute right-0 z-20 mt-1 flex w-44 flex-col gap-1 rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
                    <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={()=>open(q,true)}>Duplicate</Button>
                    {q.is_active&&<Button type="button" size="sm" variant="secondary" disabled={saving} onClick={()=>hide(q)}>Hide from students</Button>}
                    <Button type="button" size="sm" variant="danger" disabled={saving} onClick={()=>remove(q)}>Delete</Button>
                  </div>
                </details></div>
            </div>
          </article>;
        })}
        {!questions.length&&!error&&<div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center"><h4 className="font-semibold">Build your first question</h4><p className="mt-2 text-sm text-gray-500">Start with a policy or teaching topic, then add photos or text answers.</p><Button type="button" className="mt-4" onClick={()=>open()}>+ Add question</Button></div>}
      </div>}
      {pendingOrder&&<div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-wfd-gold/30 bg-white p-3 shadow-sm"><span className="flex-1 text-sm font-semibold">Question order has unsaved changes.</span>
        <Button type="button" loading={saving} onClick={()=>void run(async()=>{
          const {error}=await createClient().rpc('reorder_quiz_questions',{p_ids:questions.map(q=>q.id)});
          if(error)throw new Error(error.message);
          const next=questions.map((q,i)=>({...q,sort_order:(i+1)*10}));setQuestions(next);setPersisted(next);
        },'Question order saved.')}>Save order</Button>
        <Button type="button" variant="secondary" disabled={saving} onClick={()=>setQuestions(persisted)}>Discard order</Button></div>}
    </>}
    <Modal open={Boolean(pending)} onClose={()=>setPending(null)} title={pending?.title}>
      <p className="mb-4 text-sm text-gray-600">{pending?.body}</p><div className="flex gap-2"><Button type="button" variant="secondary" onClick={()=>setPending(null)}>Cancel</Button>
        <Button type="button" onClick={()=>{const action=pending?.action;setPending(null);action?.();}}>{pending?.confirm}</Button></div>
    </Modal>
  </Card>;
}
