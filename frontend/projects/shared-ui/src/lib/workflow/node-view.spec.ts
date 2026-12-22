import { describe, expect, it } from 'vitest';
import { durationLabel, nodeTone, timeLabel } from './node-view';

describe('nodeTone', () => {
  it('lets the SLA state colour an open node', () => {
    expect(nodeTone({ status: 'READY', slaState: 'ON_TRACK' })).toBe('active');
    expect(nodeTone({ status: 'READY', slaState: 'WARNING' })).toBe('warning');
    expect(nodeTone({ status: 'READY', slaState: 'OVERDUE' })).toBe('overdue');
  });

  it('keeps finished, paused and pending nodes in their own tone', () => {
    expect(nodeTone({ status: 'DONE', slaState: 'OVERDUE' })).toBe('done');
    expect(nodeTone({ status: 'PAUSED', slaState: 'NONE' })).toBe('paused');
    expect(nodeTone({ status: 'WAITING', slaState: 'NONE' })).toBe('pending');
    expect(nodeTone({ status: 'CANCELLED', slaState: 'NONE' })).toBe('pending');
  });
});

describe('durationLabel', () => {
  it('formats working seconds as hours and minutes', () => {
    expect(durationLabel(9000)).toBe('2 giờ 30 phút');
    expect(durationLabel(7200)).toBe('2 giờ');
    expect(durationLabel(59)).toBe('0 phút');
    expect(durationLabel(-1800)).toBe('30 phút');
  });
});

describe('timeLabel', () => {
  it('says how long is left, overdue or spent', () => {
    expect(timeLabel({ status: 'READY', remainingSeconds: 3600 })).toBe('Còn 1 giờ');
    expect(timeLabel({ status: 'READY', remainingSeconds: -3600 })).toBe('Quá hạn 1 giờ');
    expect(timeLabel({ status: 'DONE', elapsedSeconds: 1800 })).toBe('Đã làm 30 phút');
    expect(timeLabel({ status: 'WAITING' })).toBe('');
    expect(timeLabel({ status: 'READY', remainingSeconds: null })).toBe('');
  });
});
