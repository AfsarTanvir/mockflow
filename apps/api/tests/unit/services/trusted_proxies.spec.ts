import { test } from '@japa/runner';
import { trustedProxies } from '#services/trusted_proxies';

test.group('trusted proxies', () => {
  const trusted = (list: string) =>
    ['127.0.0.1', '::1', '10.0.0.5', '172.18.0.1', '203.0.113.7'].filter((address) =>
      trustedProxies(list)(address, 0)
    );

  test('false and an empty list trust nobody', ({ assert }) => {
    assert.deepEqual(trusted('false'), []);
    assert.deepEqual(trusted(''), []);
  });

  test('names, addresses and subnets', ({ assert }) => {
    assert.deepEqual(trusted('loopback'), ['127.0.0.1', '::1']);
    assert.deepEqual(trusted('203.0.113.7'), ['203.0.113.7']);
    assert.deepEqual(trusted('loopback, 10.0.0.0/8'), ['127.0.0.1', '::1', '10.0.0.5']);
    assert.notInclude(trusted('loopback, linklocal, uniquelocal'), '203.0.113.7');
  });

  test('a typing mistake stops the start', ({ assert }) => {
    assert.throws(() => trustedProxies('loopbak'));
  });
});
