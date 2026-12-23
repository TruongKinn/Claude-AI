import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AnalyzeComponent } from './analyze';
import { icons } from './icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';

const RESULT = {
  score: 60,
  skills: [
    { skill: 'Java', importance: 'MUST', status: 'MET', jdQuote: 'Need Java', cvQuote: 'Java' },
    {
      skill: 'Kubernetes',
      importance: 'MUST',
      status: 'MISSING',
      jdQuote: 'Need Kubernetes',
      cvQuote: null,
    },
  ],
  suggestions: ['Học Kubernetes'],
  usage: { millis: 1200, inputTokens: 60, outputTokens: 6, estimatedCostUsd: null },
};

describe('AnalyzeComponent', () => {
  let fixture: ComponentFixture<AnalyzeComponent>;
  let component: AnalyzeComponent;
  let http: HttpTestingController;

  const pdf = (size = 10) =>
    new File([new Uint8Array(size)], 'cv.pdf', { type: 'application/pdf' });
  const text = async () => {
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  };
  const button = () =>
    fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
  const submit = () => {
    component.selectFile(pdf());
    component.jd.set('Need Java');
    component.submit();
    return http.expectOne('/api/analyses');
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNzIcons(icons)],
    });
    fixture = TestBed.createComponent(AnalyzeComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
  });

  it('disables submit until file and job text are present', async () => {
    await fixture.whenStable();
    expect(button().disabled).toBe(true);
    component.selectFile(pdf());
    component.jd.set('Need Java');
    await fixture.whenStable();
    expect(button().disabled).toBe(false);
  });

  it('rejects a file over 5 MB before uploading', async () => {
    component.selectFile(pdf(5 * 1024 * 1024 + 1));
    component.jd.set('Need Java');
    component.submit();
    http.expectNone('/api/analyses');
    expect(await text()).toContain('vượt quá 5 MB');
  });

  it('shows score and skills', async () => {
    submit().flush(RESULT);
    const page = await text();
    expect(page).toContain('60');
    expect(page).toContain('Kubernetes');
    expect(page).toContain('Thiếu');
    expect(page).toContain('Học Kubernetes');
  });

  it('shows the server error message and no score', async () => {
    submit().flush(
      { code: 'NO_TEXT', message: 'PDF không có chữ.' },
      { status: 422, statusText: 'Unprocessable' },
    );
    expect(await text()).toContain('PDF không có chữ.');
    expect(component.result()).toBeNull();
  });

  it('clears the old result on a new submit', () => {
    submit().flush(RESULT);
    submit();
    expect(component.result()).toBeNull();
  });

  it('says the CV is sent to the AI provider', async () => {
    expect(await text()).toContain('Nội dung CV được gửi tới nhà cung cấp AI');
  });
});
