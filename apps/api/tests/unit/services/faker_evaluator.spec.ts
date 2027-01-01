import { test } from '@japa/runner';
import { evaluateBody } from '#app/services/faker_evaluator';

test.group('faker_evaluator', () => {
  /*
  |--------------------------------------------------------------------------
  | Null body pass-through
  |--------------------------------------------------------------------------
  */
  test('returns null when body is null', ({ assert }) => {
    assert.isNull(evaluateBody(null, {}));
  });

  /*
  |--------------------------------------------------------------------------
  | Path parameter substitution
  |--------------------------------------------------------------------------
  */
  test('substitutes {{param.id}} with the provided pathParam value', ({ assert }) => {
    const result = evaluateBody({ id: '{{param.id}}' }, { id: '42' });
    assert.deepEqual(result, { id: '42' });
  });

  test('keeps the literal template when the path param is missing', ({ assert }) => {
    const result = evaluateBody({ id: '{{param.missing}}' }, {});
    assert.deepEqual(result, { id: '{{param.missing}}' });
  });

  test('substitutes multiple path params in one string', ({ assert }) => {
    const result = evaluateBody(
      { url: '/users/{{param.userId}}/posts/{{param.postId}}' },
      { userId: 'u1', postId: 'p1' }
    );
    assert.deepEqual(result, { url: '/users/u1/posts/p1' });
  });

  /*
  |--------------------------------------------------------------------------
  | Faker template substitution
  |--------------------------------------------------------------------------
  */
  test('substitutes a no-arg faker template with a real value', ({ assert }) => {
    const result = evaluateBody({ name: '{{faker.person.fullName()}}' }, {});
    const name = (result as { name: string }).name;
    assert.isString(name);
    assert.notMatch(name, /\{\{faker/);
    assert.isTrue(name.length > 0);
  });

  test('never calls helpers.fake (user-controlled template engine)', ({ assert }) => {
    const out = evaluateBody({ a: '{{faker.helpers.fake("{{person.firstName}}")}}' }, {}) as {
      a: string;
    };
    assert.isTrue(out.a.startsWith('{{faker.helpers.fake'));
  });

  test('substitutes a faker template with JSON args', ({ assert }) => {
    const result = evaluateBody({ age: '{{faker.number.int({"min":18,"max":18})}}' }, {});
    const age = (result as { age: string }).age;
    // Result comes back as string because the value is interpolated into a string field
    assert.equal(age, '18');
  });

  test('renders faker dates as a bare ISO string (no extra quotes)', ({ assert }) => {
    const result = evaluateBody({ at: '{{faker.date.recent}}' }, {});
    const at = (result as { at: string }).at;
    assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.isFalse(Number.isNaN(Date.parse(at)));
  });

  test('renders a faker date inside a longer string', ({ assert }) => {
    const result = evaluateBody({ msg: 'Created {{faker.date.past}}' }, {});
    assert.match((result as { msg: string }).msg, /^Created \d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
  });

  test('still JSON-stringifies non-date object results', ({ assert }) => {
    const result = evaluateBody({ tags: '{{faker.helpers.arrayElements(["a"])}}' }, {});
    assert.equal((result as { tags: string }).tags, '["a"]');
  });

  test('falls back to literal template when faker category is unknown', ({ assert }) => {
    const result = evaluateBody({ x: '{{faker.nonexistent.method()}}' }, {});
    assert.match((result as { x: string }).x, /\{\{faker\.nonexistent\.method\}\}/);
  });

  test('falls back to literal template when faker method is unknown', ({ assert }) => {
    const result = evaluateBody({ x: '{{faker.person.notARealMethod()}}' }, {});
    assert.match((result as { x: string }).x, /\{\{faker\.person\.notARealMethod\}\}/);
  });

  /*
  |--------------------------------------------------------------------------
  | Recursive walking
  |--------------------------------------------------------------------------
  */
  test('walks nested objects and substitutes deep templates', ({ assert }) => {
    const result = evaluateBody(
      {
        user: {
          profile: {
            id: '{{param.id}}',
            name: 'static',
          },
        },
      },
      { id: '123' }
    );
    assert.deepEqual(result, {
      user: { profile: { id: '123', name: 'static' } },
    });
  });

  test('walks arrays and substitutes templates in each element', ({ assert }) => {
    const result = evaluateBody({ items: ['{{param.id}}', 'static', '{{param.id}}'] }, { id: 'x' });
    assert.deepEqual(result, { items: ['x', 'static', 'x'] });
  });

  /*
  |--------------------------------------------------------------------------
  | Non-string values pass through unchanged
  |--------------------------------------------------------------------------
  */
  test('leaves numbers, booleans, and nulls untouched', ({ assert }) => {
    const result = evaluateBody(
      {
        count: 42,
        flag: true,
        missing: null,
      },
      {}
    );
    assert.deepEqual(result, { count: 42, flag: true, missing: null });
  });

  test('leaves a string with no templates untouched', ({ assert }) => {
    const result = evaluateBody({ msg: 'hello world' }, {});
    assert.deepEqual(result, { msg: 'hello world' });
  });

  /*
  |--------------------------------------------------------------------------
  | Limits: one response stays cheap whatever the template asks for
  |--------------------------------------------------------------------------
  */
  const text = (template: string, params: Record<string, string> = {}) =>
    (evaluateBody({ a: template }, params) as { a: string }).a;

  test('limits amounts, however they are written', ({ assert }) => {
    assert.lengthOf(text('{{faker.string.alpha(100000000)}}'), 1000);
    assert.lengthOf(text('{{faker.string.alpha({"length":100000000})}}'), 1000);
    assert.lengthOf(
      text('{{faker.string.alpha({"length":{"min":100000000,"max":100000000}})}}'),
      1000
    );
    assert.lengthOf(text('{{faker.lorem.words(100000000)}}').split(' '), 1000);
    assert.lengthOf(
      JSON.parse(
        text('{{faker.date.betweens({"from":"2020-01-01","to":"2021-01-01","count":1000000})}}')
      ),
      1000
    );
  });

  test('leaves values alone', ({ assert }) => {
    assert.equal(text('{{faker.number.int({"min":5000000,"max":5000000})}}'), '5000000');
    assert.equal(text('{{faker.finance.amount({"min":5000,"max":5000})}}'), '5000.00');
    for (const method of ['arrayElement', 'objectValue']) {
      assert.equal(text(`{{faker.helpers.${method}([2500])}}`), '2500');
    }
    assert.equal(text('{{faker.helpers.shuffle([2500,2500])}}'), '[2500,2500]');
    assert.equal(text('{{faker.helpers.objectValue({"count":5000})}}'), '5000');
  });

  test('only small patterns are generated', ({ assert }) => {
    assert.match(text('{{faker.helpers.fromRegExp([A-Z]{3}-[0-9]{4})}}'), /^[A-Z]{3}-[0-9]{4}$/);
    assert.equal(
      text('{{faker.helpers.fromRegExp(a{100000000})}}'),
      '{{faker.helpers.fromRegExp}}'
    );
  });

  test('a path parameter is inserted, never evaluated', ({ assert }) => {
    const template = '{{faker.string.uuid}}';
    assert.equal(text('{{param.id}}', { id: template }), template);
  });

  test('stops a faker method that never ends', ({ assert }) => {
    const endless = '{{faker.string.sample({"length":5})}}';
    assert.equal(text(endless), endless);
    assert.match(text('{{faker.string.uuid}}'), /^[0-9a-f-]{36}$/);
  });

  test('stops after a while in a body full of templates', ({ assert }) => {
    const started = performance.now();
    const long = text('{{faker.lorem.paragraphs(1000)}}'.repeat(5000));
    const many = text('{{faker.person.fullName}}'.repeat(40_000));
    const open = text('{{faker.a.b('.repeat(80_000));
    assert.isBelow(long.length, 4_000_000);
    assert.isTrue(many.endsWith('{{faker.person.fullName}}'));
    assert.lengthOf(open, 12 * 80_000);
    assert.isBelow(performance.now() - started, 3000);
  });
});
