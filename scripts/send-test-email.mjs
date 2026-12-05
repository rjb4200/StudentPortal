/**
 * Sends one real email through the same Resend account, sender address, and
 * brand shell the Student Portal uses, without touching Supabase, auth, or any
 * student record.
 *
 * Usage:
 *   npm run email:test -- someone@example.com
 *   TEST_EMAIL_RECIPIENT=someone@example.com npm run email:test
 *
 * Requires RESEND_API_KEY (loaded from .env.local by the npm script).
 * Mirrors RosterGenerator/scripts/send-test-email.ts.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const SENDER = 'WFD EMS Portal <students@winchesterfireems.com>';
const LOGO_URL = 'https://ejjsahtohaydoogtilgp.supabase.co/storage/v1/object/public/branding/wfd-logo-1848.jpg';
const CRIMSON = '#A40104';
const CHARCOAL = '#1C1C1E';

const recipient = (process.argv[2] ?? process.env.TEST_EMAIL_RECIPIENT ?? '').trim();

if (!recipient) {
  console.error('Pass a recipient address: npm run email:test -- you@example.com');
  process.exit(1);
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
  console.error(`That does not look like an email address: ${recipient}`);
  process.exit(1);
}

const apiKey = process.env.RESEND_API_KEY;
if (!apiKey) {
  console.error(
    'RESEND_API_KEY is not set. Add it to .env.local (server-only value from the Resend dashboard) before running a live test.'
  );
  process.exit(1);
}

const sentAt = new Date().toLocaleString('en-US', {
  timeZone: process.env.DEPARTMENT_TIME_ZONE ?? 'America/New_York',
  dateStyle: 'full',
  timeStyle: 'long',
});

const html = `<div style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:${CHARCOAL};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f5;margin:0;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
        <tr>
          <td style="background:${CRIMSON};padding:30px 28px 26px 28px;text-align:center;border-bottom:6px solid ${CHARCOAL};">
            <img src="${LOGO_URL}" alt="Winchester Fire Department" width="150" style="display:block;margin:0 auto 18px auto;width:150px;max-width:150px;height:auto;border:0;" />
            <div style="font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:#ffffff;font-weight:700;">Winchester Fire Department</div>
            <div style="margin-top:8px;font-size:26px;line-height:1.2;color:#ffffff;font-weight:800;">Division of EMS</div>
          </td>
        </tr>
        <tr>
          <td style="padding:36px 34px 16px 34px;">
            <h1 style="margin:0 0 12px 0;color:${CHARCOAL};font-size:28px;line-height:1.25;font-weight:800;text-align:center;">Email delivery test</h1>
            <p style="margin:0 auto 12px auto;max-width:480px;color:#4b5563;font-size:16px;line-height:1.6;text-align:center;">
              This message was sent through the Student Portal's Resend pipeline. If you received it, outbound email is working.
            </p>
            <p style="margin:0 auto;max-width:480px;color:#6b7280;font-size:13px;line-height:1.6;text-align:center;">Sent ${sentAt}.</p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 34px 32px 34px;">
            <hr style="border:none;border-top:1px solid #e5e7eb;margin:10px 0 18px 0;" />
            <p style="margin:0;color:#6b7280;font-size:12px;line-height:1.6;text-align:center;">Winchester Fire Department &mdash; Division of EMS<br />EMS Student Training &amp; Rotation Portal</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</div>`;

const text = [
  'Student Portal email delivery test',
  '',
  "This message was sent through the Student Portal's Resend pipeline.",
  'If you received it, outbound email is working.',
  '',
  `Sent ${sentAt}.`,
].join('\n');

const response = await fetch(RESEND_ENDPOINT, {
  method: 'POST',
  headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ from: SENDER, to: [recipient], subject: 'Student Portal email test', html, text }),
});

if (!response.ok) {
  const body = await response.text().catch(() => '<unreadable>');
  console.error(`Resend rejected the message: status=${response.status}`);
  console.error(body.slice(0, 500));
  process.exit(1);
}

const payload = await response.json().catch(() => ({}));
const id = payload?.id ?? null;

console.log(`Resend accepted the message for ${recipient}.`);
console.log(`Provider message id: ${id ?? 'not returned'}`);

if (!id) {
  console.log('Check the inbox, then the junk/spam folder, for "Student Portal email test".');
  process.exit(0);
}

// Poll the provider so a silent bounce is visible instead of guessed at.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastEvent = 'queued';

for (let attempt = 0; attempt < 6; attempt += 1) {
  await sleep(2000);
  try {
    const statusResponse = await fetch(`${RESEND_ENDPOINT}/${id}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!statusResponse.ok) continue;
    const status = await statusResponse.json();
    lastEvent = status.last_event ?? lastEvent;
    if (lastEvent !== 'queued' && lastEvent !== 'sent') break;
  } catch {
    // Status polling is best-effort; the send itself already succeeded.
  }
}

console.log(`Delivery status: ${lastEvent}`);
console.log('Check the inbox, then the junk/spam folder, for "Student Portal email test".');
