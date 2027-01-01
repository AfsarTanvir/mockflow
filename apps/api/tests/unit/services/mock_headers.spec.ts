import { test } from '@japa/runner';
import { mockHeaders } from '#services/mock_headers';
import { createEndpointValidator } from '#validators/endpoint_validator';
import { parsePostmanCollection } from '#services/postman_importer';

test.group('mock_headers', () => {
  test("keeps the author's headers and adds the protective ones", ({ assert }) => {
    assert.deepEqual(mockHeaders({ 'Content-Type': 'text/html', 'X-A': '1' }, { 'X-B': '2' }), {
      'Content-Type': 'text/html',
      'X-A': '1',
      'X-B': '2',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
    });
  });

  test('the author cannot replace ours, whatever the capitals', ({ assert }) => {
    const headers = mockHeaders(
      { 'content-security-policy': "default-src 'self'", 'X-MOCKFLOW-DELAY': 'x' },
      { 'X-MockFlow-Delay': '0ms' }
    );
    assert.equal(headers['Content-Security-Policy'], 'sandbox');
    assert.equal(headers['X-MockFlow-Delay'], '0ms');
    assert.lengthOf(Object.keys(headers), 3);
  });

  test('drops what would break the response', ({ assert }) => {
    const headers = mockHeaders(
      { 'Content-Length': '3', 'content-encoding': 'gzip', 'Bad Name': 'x', 'X-Line': 'a\r\nb' },
      { 'X-MockFlow-Scenario': 'খালি' }
    );
    assert.sameMembers(Object.keys(headers), [
      'X-MockFlow-Scenario',
      'X-Content-Type-Options',
      'Content-Security-Policy',
    ]);
    assert.equal(decodeURIComponent(headers['X-MockFlow-Scenario']), 'খালি');
  });

  test('an endpoint is refused with a header that cannot be sent', async ({ assert }) => {
    const save = (responseHeaders: Record<string, string>) =>
      createEndpointValidator.validate({ method: 'GET', path: '/a', responseHeaders });
    const message = (e: any) => e.messages[0].message;
    assert.deepEqual((await save({ 'X-A': '1' })).responseHeaders, { 'X-A': '1' });
    assert.match(
      await save({ 'Bad Name': '1' }).then(String, message),
      /"Bad Name" is not a valid/
    );
    assert.match(
      await save({ 'X-A': 'a\nb' }).then(String, message),
      /"X-A" header has characters/
    );
  });

  test('a recorded response is imported without its connection headers', ({ assert }) => {
    const result = parsePostmanCollection({
      info: { name: 'c', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/' },
      item: [
        {
          name: 'a',
          request: { method: 'GET', url: 'https://x.test/a' },
          response: [
            {
              code: 200,
              body: '{}',
              header: [
                { key: 'Content-Length', value: '2' },
                { key: 'X-A', value: '1' },
              ],
            },
          ],
        },
      ],
    });
    assert.deepEqual('endpoints' in result && result.endpoints[0].responseHeaders, { 'X-A': '1' });
  });

  test('a cookie of a mock stays on its own host', ({ assert }) => {
    const sent = mockHeaders({ 'set-cookie': 'a=1; Path=/; Domain=.x.test; HttpOnly' }, {});
    assert.equal(sent['set-cookie'], 'a=1; Path=/; HttpOnly');
  });
});
