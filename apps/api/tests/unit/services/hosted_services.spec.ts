import { test } from '@japa/runner';
import { parseRedisUrl } from '#services/redis_url';
import { brevoTransport } from '#services/brevo_transport';
import nodemailer from 'nodemailer';

test.group('hosted services', (group) => {
  const realFetch = globalThis.fetch;
  group.each.teardown(() => {
    globalThis.fetch = realFetch;
  });

  test('a Redis address', ({ assert }) => {
    assert.deepEqual(parseRedisUrl('rediss://default:p%40ss@eu1.example.com:6380'), {
      host: 'eu1.example.com',
      port: 6380,
      username: 'default',
      password: 'p@ss',
      db: 0,
      tls: { servername: 'eu1.example.com' },
    });
    const plain = parseRedisUrl('redis://localhost/2');
    assert.deepEqual([plain.port, plain.db, plain.tls], [6379, 2, undefined]);
    assert.throws(() => parseRedisUrl('https://example.com'), /must start with redis/);
  });

  const mail = {
    from: { name: 'MockFlow', address: 'hi@example.com' },
    to: 'ann@example.com',
    subject: 'Hello',
    html: '<p>Hi</p>',
    text: 'Hi',
  };

  test('email through the Brevo API', async ({ assert }) => {
    let sent: { url: string; headers: Record<string, string>; body: unknown } | undefined;
    globalThis.fetch = async (url, init) => {
      const headers = init!.headers as Record<string, string>;
      sent = { url: String(url), headers, body: JSON.parse(init!.body as string) };
      return Response.json({ messageId: '<1@brevo>' }, { status: 201 });
    };
    const info = await nodemailer.createTransport(brevoTransport('key-1')).sendMail(mail);
    assert.equal(info.messageId, '<1@brevo>');
    assert.equal(sent?.url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(sent?.headers['api-key'], 'key-1');
    assert.deepEqual(sent?.body, {
      sender: { email: 'hi@example.com', name: 'MockFlow' },
      to: [{ email: 'ann@example.com' }],
      subject: 'Hello',
      htmlContent: '<p>Hi</p>',
      textContent: 'Hi',
    });
  });

  test('says why Brevo refused an email', async ({ assert }) => {
    globalThis.fetch = async () => Response.json({ message: 'Key not found' }, { status: 401 });
    const transport = nodemailer.createTransport(brevoTransport('bad'));
    await assert.rejects(() => transport.sendMail(mail), 'Brevo answered 401: Key not found');
  });
});
