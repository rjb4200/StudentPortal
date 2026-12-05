import { describe, it, expect, beforeEach, vi } from 'vitest';

const state = vi.hoisted(() => ({ apiKey: 're_test_key' as string | undefined }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    get RESEND_API_KEY() {
      return state.apiKey;
    },
    SUPABASE_SERVICE_ROLE_KEY: 'service-role',
  },
}));

import { sendEmail } from '@/lib/email';

describe('sendEmail', () => {
  beforeEach(() => {
    state.apiKey = 're_test_key';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('posts to Resend and returns the message id', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'msg_123' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(result).toEqual({ ok: true, id: 'msg_123' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body));
    expect(body.from).toBe('WFD EMS Portal <students@winchesterfireems.com>');
    expect(body.to).toBe('student@example.com');
  });

  it('passes through a custom from and attachments', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'msg_456' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendEmail({
      to: ['a@example.com', 'b@example.com'],
      subject: 'MOU',
      html: '<p>MOU</p>',
      from: 'Custom <custom@winchesterfireems.com>',
      attachments: [{ filename: 'mou.pdf', content: 'AAA', content_type: 'application/pdf' }],
    });

    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.from).toBe('Custom <custom@winchesterfireems.com>');
    expect(body.to).toEqual(['a@example.com', 'b@example.com']);
    expect(body.attachments).toHaveLength(1);
  });

  it('includes the plain-text alternative only when provided', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'msg_789' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' });
    await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    const withText = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    const withoutText = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
    expect(withText.text).toBe('Hi');
    expect(withoutText).not.toHaveProperty('text');
  });

  it('returns ok:false without calling Resend when the API key is missing', async () => {
    state.apiKey = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(result).toEqual({ ok: false, error: 'RESEND_API_KEY not configured' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('RESEND_API_KEY is not configured'));
  });

  it('surfaces the Resend status and logs the response body on rejection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('domain is not verified', { status: 403 })));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(result).toEqual({ ok: false, error: 'Resend returned 403' });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('status=403'));
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('domain is not verified'));
  });

  it('reports a timeout when the request aborts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      })
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await sendEmail({ to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Email send timed out after 5s');
  });
});
