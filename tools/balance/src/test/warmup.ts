import { beforeAll } from 'vitest';
import { scenarios11b2 } from '../speedup11b2';

/** Per test file: the 11B-2 scenarios every later section builds on (cached), so the first test does not pay for them. */
beforeAll(() => {
  scenarios11b2();
});
