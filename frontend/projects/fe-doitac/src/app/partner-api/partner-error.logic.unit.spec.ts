import { describe, expect, it } from 'vitest';
import { ApiProblemError } from 'shared-ui';
import { partnerErrorKind } from './partner-error.logic';

const problem = (status: number, code = `HTTP_${status}`) => new ApiProblemError({ code }, status);

describe('partnerErrorKind', () => {
  it.each([
    [0, 'network'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [409, 'conflict'],
    [413, 'tooLarge'],
    [415, 'fileType'],
    [422, 'invalid'],
    [429, 'rateLimited'],
    [500, 'unknown'],
  ])('%i -> %s', (status, kind) => {
    expect(partnerErrorKind(problem(status))).toBe(kind);
  });

  it('đọc được HttpErrorResponse và lỗi lạ', () => {
    expect(partnerErrorKind({ status: 403 })).toBe('forbidden');
    expect(partnerErrorKind(new Error('x'))).toBe('unknown');
  });
});
