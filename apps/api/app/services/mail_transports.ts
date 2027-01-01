import type { SendMailOptions, Transport } from 'nodemailer';

/**
 * Nodemailer transports for mail services that take HTTPS requests: free hosts often block the
 * ports SMTP uses.
 */

interface Address {
  address: string;
  name?: string;
}

const person = (who: unknown) => {
  const { address, name } = typeof who === 'string' ? { address: who } : (who as Address);
  return { email: address, ...(name && { name }) };
};

type Answer = Record<string, unknown>;

interface MailApi {
  name: string;
  url: string;
  headers: Record<string, string>;
  body: (mail: SendMailOptions) => object;
  messageId: (answer: Answer) => unknown;
  problem: (answer: Answer) => unknown;
}

function apiTransport(api: MailApi): Transport<{ messageId: string }> {
  async function send(mail: SendMailOptions) {
    const response = await fetch(api.url, {
      method: 'POST',
      headers: {
        ...api.headers,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(api.body(mail)),
      signal: AbortSignal.timeout(15_000),
    });
    const answer = (await response.json().catch(() => ({}))) as Answer;
    if (!response.ok) {
      throw new Error(`${api.name} answered ${response.status}: ${api.problem(answer) ?? ''}`);
    }
    return { messageId: String(api.messageId(answer) ?? '') };
  }

  return {
    name: api.name,
    version: '1',
    send: (mail, done) => {
      send(mail.data).then(
        (info) => done(null, info),
        (error) => done(error, { messageId: '' })
      );
    },
  };
}

export const brevoTransport = (apiKey: string) =>
  apiTransport({
    name: 'Brevo',
    url: 'https://api.brevo.com/v3/smtp/email',
    headers: { 'api-key': apiKey },
    body: ({ from, to, subject, html, text }) => ({
      sender: person(from),
      to: [person(to)],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    messageId: (answer) => answer.messageId,
    problem: (answer) => answer.message,
  });

export const mailtrapTransport = (token: string) =>
  apiTransport({
    name: 'Mailtrap',
    url: 'https://send.api.mailtrap.io/api/send',
    headers: { authorization: `Bearer ${token}` },
    body: ({ from, to, subject, html, text }) => ({
      from: person(from),
      to: [person(to)],
      subject,
      html,
      text,
    }),
    messageId: (answer) => (answer.message_ids as string[] | undefined)?.[0],
    problem: (answer) => (answer.errors as string[] | undefined)?.join(', ') ?? answer.error,
  });
