import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from '../layout/theme.service';
import { LiquidGlassService } from './liquid-glass.service';
import { LIQUID_GL_LOADER, XnkLensDirective } from './xnk-lens.directive';

@Component({
  imports: [XnkLensDirective],
  template: `<main class="xnk-shell__content">
    @if (show()) {
      <header data-liquid-ignore><div id="lens" xnkLens></div><button>Lưu</button></header>
    }
    <p id="data">{{ data() }}</p>
  </main>`,
})
class HostComponent {
  readonly show = signal(true);
  readonly data = signal('cũ');
}

function setup() {
  const lens = { destroy: vi.fn(), renderer: { captureSnapshot: vi.fn(() => Promise.resolve(true)) } };
  const create = vi.fn((_options: { target: string; tint?: string | null }) => lens);
  const load = vi.fn(() => Promise.resolve(create));
  TestBed.configureTestingModule({ providers: [{ provide: LIQUID_GL_LOADER, useValue: load }] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return { lens, create, load, fixture, glass: TestBed.inject(LiquidGlassService) };
}

describe('Liquid Glass', () => {
  beforeEach(() => localStorage.clear());

  it('mặc định tắt và không tải liquid-gl', () => {
    const { load, glass } = setup();
    expect(glass.enabled()).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it('nhớ lựa chọn trong localStorage', () => {
    const { glass } = setup();
    glass.toggle();
    TestBed.tick();
    expect(localStorage.getItem('xnk-liquid-glass')).toBe('1');
    expect(document.documentElement.dataset['liquidGlass']).toBe('on');
  });

  it('bật thì dựng kính, tắt thì gỡ', async () => {
    const { create, lens, glass } = setup();
    glass.toggle();
    TestBed.tick();
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0].target).toBe('#lens');
    glass.toggle();
    TestBed.tick();
    expect(lens.destroy).toHaveBeenCalledTimes(1);
  });

  it('tắt trong lúc đang tải thì không dựng kính', async () => {
    const { create, load, glass } = setup();
    glass.toggle();
    TestBed.tick();
    glass.toggle();
    TestBed.tick();
    await load.mock.results[0].value;
    await Promise.resolve();
    expect(create).not.toHaveBeenCalled();
  });

  it('đổi sáng/tối thì dựng lại với màu kính khác', async () => {
    const { create, lens, glass } = setup();
    glass.toggle();
    TestBed.tick();
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    TestBed.inject(ThemeService).toggle();
    TestBed.tick();
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(lens.destroy).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[1][0].tint).not.toBe(create.mock.calls[0][0].tint);
  });

  it('dữ liệu đổi thì chụp lại nền một lần; chuyển trang thì gỡ kính', async () => {
    const { create, lens, glass, fixture } = setup();
    glass.toggle();
    TestBed.tick();
    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    fixture.componentInstance.data.set('mới');
    fixture.detectChanges();
    await vi.waitFor(() => expect(lens.renderer.captureSnapshot).toHaveBeenCalledTimes(1));
    fixture.componentInstance.show.set(false);
    fixture.detectChanges();
    expect(lens.destroy).toHaveBeenCalledTimes(1);
  });
});
