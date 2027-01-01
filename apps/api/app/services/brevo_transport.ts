import type { SendMailOptions, Transport } from 'nodemailer';

interface Address {
  address: string;
  name?: string;
}

const person = (who: unknown) => {
  const { address, name } = typeof who === 'string' ? { address: who } : (who as Address);
  return { email: address, ...(name && { name }) };
};

/** Nodemailer transport for Brevo's HTTPS API: free hosts often block the ports SMTP uses. */
export function brevoTransport(apiKey: string): Transport<{ messageId: string }> {
  async function send({ from, to, subject, html, text }: SendMailOptions) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: person(from),
        to: [person(to)],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const answer = (await response.json().catch(() => ({}))) as Record<string, string>;
    if (!response.ok) throw new Error(`Brevo answered ${response.status}: ${answer.message ?? ''}`);
    return { messageId: answer.messageId ?? '' };
  }

  return {
    name: 'brevo',
    version: '1',
    send: (mail, done) => {
      send(mail.data).then(
        (info) => done(null, info),
        (error) => done(error, { messageId: '' })
      );
    },
  };
}
