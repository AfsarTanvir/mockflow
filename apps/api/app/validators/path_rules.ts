import vine from '@vinejs/vine';
import { pathProblem } from '#services/path_matcher';

const matchable = vine.createRule((value, _, field) => {
  if (!field.isValid) return;
  const problem = pathProblem(value as string);
  if (problem) field.report(problem, 'path', field);
});

/** An endpoint's path: a pattern that mock requests can be matched against. Fresh node per call. */
export const endpointPath = () =>
  vine.string().trim().startsWith('/').maxLength(500).use(matchable());
