import { ApiProblemError } from 'shared-ui';
import { describe, expect, it } from 'vitest';
import { aiCheckErrorMessage, canRunAiCheck, checkResultTone, findingCodeLabel, findingSeverityTone, supportsAiCheck } from './document-ai-check.logic';

describe('AI đối chiếu chứng từ', () => {
  it('chỉ hỗ trợ hóa đơn và phiếu đóng gói', () => {
    expect(supportsAiCheck('COMMERCIAL_INVOICE')).toBe(true);
    expect(supportsAiCheck('PACKING_LIST')).toBe(true);
    expect(supportsAiCheck('CUSTOMS_DECLARATION')).toBe(false);
  });

  it('cần quyền tải tệp và có tệp sạch', () => {
    const clean = [{ id: 'f', scanStatus: 'CLEAN' as const }];
    expect(canRunAiCheck(['document:download'], clean)).toBe(true);
    expect(canRunAiCheck(['document:read'], clean)).toBe(false);
    expect(canRunAiCheck(['document:download'], [{ id: 'f', scanStatus: 'PENDING' }])).toBe(false);
    expect(canRunAiCheck(['document:download'], [])).toBe(false);
  });

  it('nhãn và màu của kết quả, điểm lệch', () => {
    expect(checkResultTone('INCONCLUSIVE')).toBe('pending');
    expect(findingCodeLabel('CROSS_DOCUMENT_QUANTITY')).toContain('phiếu đóng gói');
    expect(findingSeverityTone('MISMATCH')).toBe('rejected');
    expect(findingSeverityTone('WARNING')).toBe('pending');
  });

  it('mỗi mã lỗi có thông báo riêng', () => {
    const texts = [403, 422, 429, 503, 500].map((s) => aiCheckErrorMessage(new ApiProblemError({ code: 'X' }, s)));
    expect(new Set(texts).size).toBe(5);
    const detailed = new ApiProblemError({ code: 'X', errors: [{ field: 'file', message: 'Tệp quá dài' }] }, 422);
    expect(aiCheckErrorMessage(detailed)).toBe('Tệp quá dài');
    expect(aiCheckErrorMessage(new ApiProblemError({ code: 'X', detail: 'Tệp vượt quá 20 MB' }, 422))).toBe('Tệp vượt quá 20 MB');
  });
});
