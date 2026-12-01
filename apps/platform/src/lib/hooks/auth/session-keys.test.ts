import { expect, it } from 'vitest';
import { auth } from './fetch-key-factory';
import { user } from '../user/fetch-key-factory';
it('isolates current-user and profile queries by authenticated session', () => {
	expect(auth.getCurrentUser('actor-a').keys()).not.toEqual(auth.getCurrentUser('actor-b').keys());
	expect(user.getUserProfile('actor-a').keys()).not.toEqual(user.getUserProfile('actor-b').keys());
	expect(auth.getCurrentUser('actor-a').path).toBe(auth.getCurrentUser('actor-b').path);
});
