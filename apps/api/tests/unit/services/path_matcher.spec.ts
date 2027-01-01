import { test } from '@japa/runner';
import { matchPath, pathProblem } from '#services/path_matcher';

test.group('endpoint paths', () => {
  test('usual paths are fine', ({ assert }) => {
    for (const path of [
      '/',
      '/users/:id',
      '/users/:id(\\d+)',
      '/users/:id(\\d+).json',
      '/files/:rest*',
      '/(.*)',
      '/:kind(cats|dogs)/:id?',
      '/:from-:to',
      '/v1.0/a_b-c~d',
    ]) {
      assert.isNull(pathProblem(path), path);
    }
  });

  test('paths that do not compile are refused', ({ assert }) => {
    for (const path of ['/a/*', '*', '/a/(', '/a?b', '/a+b', '/:a:b', '/:a/:a(', '/:']) {
      assert.isString(pathProblem(path), path);
    }
    assert.include(pathProblem('/users/{id}')!, ':id');
  });

  test('patterns that can take very long to match are refused', ({ assert }) => {
    for (const path of [
      '/:x((?:a+)+)',
      '/a(\\d+)+',
      '/:rest(.*)*',
      '/(\\w+)a(\\w+)a(\\w+)a',
      '/(.*)a(.*)b(.*)c',
      '/:a*/:b*/:c*',
    ]) {
      assert.isString(pathProblem(path), path);
      assert.isNull(matchPath(path, '/aaaa'), path);
    }
  });

  test('the slowest allowed patterns stay quick', ({ assert }) => {
    const start = Date.now();
    matchPath('/(.*)x(.*)y', `/${'x'.repeat(2000)}`);
    matchPath('/:a*/b/:b*/c', '/b'.repeat(1000));
    assert.isBelow(Date.now() - start, 200);
    assert.isNull(matchPath('/(.*)', `/${'x'.repeat(5000)}`));
  });

  test('parameters are decoded, and a stray % is kept', ({ assert }) => {
    assert.deepEqual(matchPath('/u/:name', '/u/a%20b'), { name: 'a b' });
    assert.deepEqual(matchPath('/u/:name', '/u/100%'), { name: '100%' });
    assert.isNull(matchPath('/u/:name', '/v/1'));
  });
});
