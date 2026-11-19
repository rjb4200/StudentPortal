'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadQuizPhoto } from '@/lib/supabase/storage';
import type { AnswerDraft, QuestionType, QuizErrors } from '@/lib/quiz-editor';

export function QuizAnswerEditor({ answer, index, count, type, errors, onChange, onMove, onRemove, onUploading }: {
  answer: AnswerDraft; index: number; count: number; type: QuestionType; errors: QuizErrors;
  onChange: (answer: AnswerDraft) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onUploading: (pending: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [imageError, setImageError] = useState(false);
  const mounted = useRef(true);
  const latest = useRef(answer);
  latest.current = answer;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => setImageError(false), [answer.image_url]);
  const error = (field: string) => errors[`${answer.key}-${field}`];
  async function upload(file?: File) {
    if (!file || uploading) return;
    setUploading(true); onUploading(true); setUploadError('');
    try {
      const url = await uploadQuizPhoto(file);
      if (mounted.current) onChange({ ...latest.current, image_url:url });
    } catch (e) {
      if (mounted.current) setUploadError(e instanceof Error ? e.message : 'Upload failed. Please try again.');
    } finally {
      if (mounted.current) { setUploading(false); onUploading(false); }
    }
  }
  return <section aria-label={`Answer ${index+1}`} className={`rounded-xl border p-4 ${answer.is_active ? 'border-gray-200 bg-white' : 'border-dashed border-gray-300 bg-gray-50'}`}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-100 text-sm font-bold">{index+1}</span>
        <h5 className="font-semibold">Answer {index+1}</h5>{!answer.is_active && <span className="text-xs text-gray-500">Excluded from question</span>}</div>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="secondary" aria-label={`Move answer ${index+1} up`} disabled={index===0 || uploading} onClick={()=>onMove(-1)}>↑</Button>
        <Button type="button" size="sm" variant="secondary" aria-label={`Move answer ${index+1} down`} disabled={index===count-1 || uploading} onClick={()=>onMove(1)}>↓</Button>
        <Button type="button" size="sm" variant="secondary" disabled={uploading} onClick={onRemove}>Remove</Button>
      </div>
    </div>
    <div className="space-y-4">
      {type==='text_choice' ? <Input id={`${answer.key}-option_text`} label="Answer text" value={answer.option_text ?? ''} error={error('option_text')}
        onChange={e=>onChange({...answer,option_text:e.target.value})} /> : <>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {answer.image_url && <img src={answer.image_url} alt={answer.label || `Answer ${index+1} preview`} onError={()=>setImageError(true)} className="h-32 w-full rounded-lg bg-gray-50 object-contain sm:w-44" />}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-700">{answer.image_url ? 'Replace image' : 'Upload image'}
              <input aria-label={`Upload image for answer ${index+1}`} type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading}
                className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2"
                onChange={e=>{ void upload(e.target.files?.[0]); e.target.value=''; }} />
            </label>
            <p className="text-xs text-gray-500">JPEG, PNG, WebP or GIF · up to 5 MB</p>
            {uploading && <p role="status" className="text-sm text-gray-600">Uploading image…</p>}
            {uploadError && <p role="alert" className="text-sm text-wfd-crimson">{uploadError} The saved image has not changed.</p>}
            {imageError && <p role="alert" className="text-sm text-wfd-crimson">Image preview unavailable. Check the URL or upload a replacement.</p>}
          </div>
        </div>
        {error('image_url') && <p id={`${answer.key}-image-error`} className="text-sm text-wfd-crimson">{error('image_url')}</p>}
        <details open={Boolean(error('image_url')) || undefined}><summary className="cursor-pointer text-sm text-gray-600">Use an image URL instead</summary>
          <Input id={`${answer.key}-image_url`} className="mt-2" label="Image URL" value={answer.image_url ?? ''} error={error('image_url')} disabled={uploading} onChange={e=>onChange({...answer,image_url:e.target.value})} />
        </details>
        <Input id={`${answer.key}-label`} label="Photo label (shown during answer review)" value={answer.label} error={error('label')} onChange={e=>onChange({...answer,label:e.target.value})} />
      </>}
      <label className="flex items-center gap-2 rounded-lg bg-wfd-sage/10 p-3 text-sm font-semibold text-wfd-charcoal">
        <input type="checkbox" checked={answer.is_non_compliant} onChange={e=>onChange({...answer,is_non_compliant:e.target.checked})} className="h-4 w-4" />
        Correct selection{type==='photo_grid' ? ' — shows a policy violation' : ''}
      </label>
      <div><label htmlFor={`${answer.key}-reason`} className="mb-1 block text-sm font-medium text-gray-700">Explanation for student feedback</label>
        <textarea id={`${answer.key}-reason`} value={answer.reason} rows={3} aria-invalid={Boolean(error('reason'))} aria-describedby={error('reason') ? `${answer.key}-reason-error` : undefined}
          className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-wfd-crimson ${error('reason') ? 'border-wfd-crimson' : 'border-gray-300'}`}
          onChange={e=>onChange({...answer,reason:e.target.value})} />
        {error('reason') && <p id={`${answer.key}-reason-error`} className="text-sm text-wfd-crimson">{error('reason')}</p>}
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-600"><input type="checkbox" checked={answer.is_active} onChange={e=>onChange({...answer,is_active:e.target.checked})} />Include in student question</label>
    </div>
  </section>;
}
