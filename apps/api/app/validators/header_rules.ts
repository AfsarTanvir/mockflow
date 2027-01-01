import vine from '@vinejs/vine';
import { headerProblem } from '#services/mock_headers';

const sendable = vine.createRule((value, _, field) => {
  for (const [name, text] of Object.entries(value as Record<string, string>)) {
    const problem = headerProblem(name, text);
    if (problem) field.report(problem, 'header', field);
  }
});

/** Response headers of a mock: names and values that can be sent. Fresh nodes per call. */
export const headersRecord = () => vine.record(vine.string()).use(sendable());
