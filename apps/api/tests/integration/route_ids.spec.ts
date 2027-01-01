import { test } from '@japa/runner';
import router from '@adonisjs/core/services/router';

const ID_PARAM = /:(id|\w+Id)\b/g;

/** PostgreSQL refuses an id that isn't a UUID, so such a request must not reach a controller. */
test.group('route ids', (group) => {
  // The HTTP server commits the router at startup; tests run without one.
  group.setup(() => router.commit());

  test('every route with an id takes a UUID and nothing else', ({ assert }) => {
    const routes = Object.values(router.toJSON())
      .flat()
      .filter((r) => r.pattern.match(ID_PARAM));
    assert.isAbove(routes.length, 50);

    for (const { pattern, methods } of routes) {
      /** The route's address with good ids, except for the one named `bad`. */
      const match = (bad?: string) => {
        const url = pattern
          .replace(ID_PARAM, (param) => (param === bad ? 'not-an-id' : crypto.randomUUID()))
          .replace(/:\w+/g, 'x');
        return router.match(url, methods[0], false)?.route.pattern;
      };

      assert.equal(match(), pattern, `${methods[0]} ${pattern} takes UUIDs`);
      for (const param of pattern.match(ID_PARAM)!) {
        // Another route may match: GET /api/companies/:slug looks like /api/companies/:id.
        assert.notEqual(match(param), pattern, `${methods[0]} ${pattern} refuses a bad ${param}`);
      }
    }
  });
});
