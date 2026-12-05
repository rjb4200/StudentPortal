export { escHtml } from '@/lib/esc-html';
export { buildEmailHtml, EMAIL_LOGO_URL, EMAIL_CRIMSON, EMAIL_CHARCOAL } from '@/lib/email-html';

import 'server-only';
import { serverEnv } from '@/lib/env.server';

export interface SendEmailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  attachments?: { filename: string; content: string; content_type: string }[];
}

interface SendEmailResult {
  ok: boolean;
  error?: string;
  id?: string;
}

const DEFAULT_TIMEOUT_MS = 5000;

export async function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const { to, subject, html, from = 'WFD EMS Portal <students@winchesterfireems.com>' } = params;

  if (!serverEnv.RESEND_API_KEY) {
    console.error('Resend email not sent: RESEND_API_KEY is not configured');
    return { ok: false, error: 'RESEND_API_KEY not configured' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serverEnv.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
        ...(params.text ? { text: params.text } : {}),
        attachments: params.attachments,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '<unreadable>');
      console.error(`Resend email failed: status=${res.status} body=${body.substring(0, 200)}`);
      return { ok: false, error: `Resend returned ${res.status}` };
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: data.id };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    if ((e as Error)?.name === 'AbortError') {
      console.error(`Resend email timed out after ${DEFAULT_TIMEOUT_MS}ms`);
      return { ok: false, error: `Email send timed out after ${DEFAULT_TIMEOUT_MS / 1000}s` };
    }
    console.error('Resend email failed:', message);
    return { ok: false, error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}
