import { test } from '@japa/runner';
import nodemailer from 'nodemailer';
import {
  getFromAddress,
  hasEmailTransport,
  sendInviteEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '#app/services/email_service';

/**
 * Both helpers read from process.env. Each test snapshots and restores the
 * relevant env vars so tests don't leak into each other.
 */
const ENV_KEYS = [
  'BREVO_API_KEY',
  'MAILTRAP_TOKEN',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
] as const;

function snapshotEnv(): Record<string, string | undefined> {
  const snap: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) snap[k] = process.env[k];
  return snap;
}

function restoreEnv(snap: Record<string, string | undefined>): void {
  for (const k of ENV_KEYS) {
    if (snap[k] === undefined) delete process.env[k];
    else process.env[k] = snap[k];
  }
}

function clearEnv(): void {
  for (const k of ENV_KEYS) delete process.env[k];
}

test.group('email_service / hasEmailTransport', (group) => {
  let snap: Record<string, string | undefined>;
  group.each.setup(() => {
    snap = snapshotEnv();
    clearEnv();
    return () => restoreEnv(snap);
  });

  test('returns false when no credentials are set', ({ assert }) => {
    assert.isFalse(hasEmailTransport());
  });

  test('returns true when MAILTRAP_TOKEN is set', ({ assert }) => {
    process.env.MAILTRAP_TOKEN = 'some-token';
    assert.isTrue(hasEmailTransport());
  });

  test('returns true when both SMTP_USER and SMTP_PASS are set', ({ assert }) => {
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    assert.isTrue(hasEmailTransport());
  });

  test('returns false when only SMTP_USER is set (no pass)', ({ assert }) => {
    process.env.SMTP_USER = 'user';
    assert.isFalse(hasEmailTransport());
  });

  test('returns false when only SMTP_PASS is set (no user)', ({ assert }) => {
    process.env.SMTP_PASS = 'pass';
    assert.isFalse(hasEmailTransport());
  });

  test('returns true when MAILTRAP_TOKEN is set even without SMTP creds', ({ assert }) => {
    process.env.MAILTRAP_TOKEN = 'token';
    assert.isFalse(!!process.env.SMTP_USER);
    assert.isTrue(hasEmailTransport());
  });

  test('returns true when both Mailtrap and SMTP are set', ({ assert }) => {
    process.env.MAILTRAP_TOKEN = 'token';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    assert.isTrue(hasEmailTransport());
  });
});

test.group('email_service / getFromAddress', (group) => {
  let snap: Record<string, string | undefined>;
  group.each.setup(() => {
    snap = snapshotEnv();
    clearEnv();
    return () => restoreEnv(snap);
  });

  test('falls back to default name + email when SMTP_FROM is unset', ({ assert }) => {
    const from = getFromAddress();
    assert.equal(from.name, 'MockFlow');
    assert.equal(from.address, 'hello@demomailtrap.co');
  });

  test('parses "Name <email>" format', ({ assert }) => {
    process.env.SMTP_FROM = 'MockFlow <hello@example.com>';
    const from = getFromAddress();
    assert.equal(from.name, 'MockFlow');
    assert.equal(from.address, 'hello@example.com');
  });

  test('parses quoted name in "Name <email>" format', ({ assert }) => {
    process.env.SMTP_FROM = '"My App" <noreply@example.com>';
    const from = getFromAddress();
    assert.equal(from.name, 'My App');
    assert.equal(from.address, 'noreply@example.com');
  });

  test('falls back to default name when only address provided', ({ assert }) => {
    process.env.SMTP_FROM = 'plain@example.com';
    const from = getFromAddress();
    assert.equal(from.name, 'MockFlow');
    assert.equal(from.address, 'plain@example.com');
  });

  test('trims whitespace around name and address', ({ assert }) => {
    process.env.SMTP_FROM = '   Spaces   <  hello@example.com  >  ';
    const from = getFromAddress();
    assert.equal(from.name, 'Spaces');
    assert.equal(from.address, 'hello@example.com');
  });
});

test.group('email_service / content', (group) => {
  let snap: Record<string, string | undefined>;
  let sent: { subject: string; html: string; text: string }[];
  const { createTransport } = nodemailer;

  group.each.setup(() => {
    snap = snapshotEnv();
    clearEnv();
    Object.assign(process.env, { SMTP_USER: 'u', SMTP_PASS: 'p' });
    sent = [];
    const fake = { sendMail: async (mail: (typeof sent)[number]) => sent.push(mail) && {} };
    nodemailer.createTransport = (() => fake) as unknown as typeof createTransport;
    return () => {
      nodemailer.createTransport = createTransport;
      restoreEnv(snap);
    };
  });

  test('names are shown as typed and never as HTML', async ({ assert }) => {
    const name = `<a href="https://example.com">Ann & Bo's</a>`;
    const shown = '&lt;a href=&quot;https://example.com&quot;&gt;Ann &amp; Bo&#x27;s&lt;/a&gt;';
    const toEmail = '"<b>x</b>"@example.com';
    await sendVerificationEmail({ toEmail, userName: name, verificationToken: 'tok1' });
    await sendPasswordResetEmail({ toEmail, userName: name, resetToken: 'tok2' });
    await sendInviteEmail({
      toEmail,
      inviterName: name,
      projectName: name,
      role: 'viewer',
      inviteToken: 'tok3',
    });

    assert.lengthOf(sent, 3);
    for (const [i, mail] of sent.entries()) {
      assert.include(mail.html, shown);
      assert.notInclude(mail.html, 'example.com">Ann');
      assert.notInclude(mail.html, '<b>x');
      assert.include(mail.text, name);
      const link = mail.html.match(/<a href="([^"]+)"/)![1];
      assert.match(link, new RegExp(`^http.*tok${i + 1}$`));
      assert.lengthOf(mail.html.match(/<a /g)!, 1);
    }
  });
});
