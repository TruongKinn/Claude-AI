import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { canComplete, parseDefinition, parseHolidays, workflowErrorMessage } from './workflow.logic';

describe('parseDefinition', () => {
  it('accepts a JSON object with key, trigger and nodes', () => {
    const parsed = parseDefinition('{"key":"k","trigger":{},"nodes":[]}');
    expect(parsed.definition?.key).toBe('k');
    expect(parsed.error).toBeNull();
  });

  it('explains bad JSON and missing parts instead of sending them', () => {
    expect(parseDefinition('{').error).toContain('JSON');
    expect(parseDefinition('[]').error).toContain('key');
    expect(parseDefinition('{"key":"k","trigger":{}}').error).toContain('nodes');
    expect(parseDefinition('null').definition).toBeNull();
  });
});

describe('parseHolidays', () => {
  it('reads one date per line or comma and drops duplicates', () => {
    expect(parseHolidays('2027-01-01\n 2027-02-06, 2027-01-01')).toEqual({
      dates: ['2027-01-01', '2027-02-06'],
      invalid: [],
    });
  });

  it('reports what is not a real date', () => {
    expect(parseHolidays('2027-02-30 abc').invalid).toEqual(['2027-02-30', 'abc']);
    expect(parseHolidays('  ').dates).toEqual([]);
  });
});

describe('workflowErrorMessage', () => {
  it('prefers the server reason and explains the status codes', () => {
    expect(workflowErrorMessage({ status: 403 })).toContain('quyền');
    expect(workflowErrorMessage({ status: 409, error: { detail: 'Bước đã xong' } })).toBe('Bước đã xong');
    expect(workflowErrorMessage({ status: 409 })).toContain('Tải lại');
    expect(workflowErrorMessage({ status: 422, error: { errors: [{ field: 'nodes', message: 'Có vòng' }] } })).toBe('Có vòng');
    expect(workflowErrorMessage(new Error('x'))).toContain('Thử lại');
  });
});

describe('canComplete', () => {
  it('never offers Complete on a step that only a business event can finish', () => {
    expect(canComplete({ type: 'MANUAL' })).toBe(true);
    expect(canComplete({ type: 'EVENT' })).toBe(false);
  });
});
