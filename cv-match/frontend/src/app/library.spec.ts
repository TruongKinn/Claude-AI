import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { AskComponent } from './ask';
import { icons } from './icons';
import { JobsComponent } from './jobs';

const JOB = { id: 'j1', title: 'Backend', content: 'Need Java', createdAt: '2026-12-23T00:00:00Z' };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideNzIcons(icons)],
  });
  return TestBed.inject(HttpTestingController);
}

const text = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
};

describe('JobsComponent', () => {
  it('lists and deletes jobs', async () => {
    const http = setup();
    const fixture = TestBed.createComponent(JobsComponent);
    fixture.detectChanges();
    http.expectOne('/api/jobs').flush([JOB]);
    expect(await text(fixture)).toContain('Backend');
    fixture.componentInstance.remove('j1');
    http.expectOne({ method: 'DELETE', url: '/api/jobs/j1' }).flush(null);
    http.expectOne('/api/jobs').flush([]);
    expect(await text(fixture)).not.toContain('Backend');
  });
});

describe('AskComponent', () => {
  const ask = (reply: object) => {
    const http = setup();
    const fixture = TestBed.createComponent(AskComponent);
    fixture.componentInstance.question.set('Cần gì?');
    fixture.componentInstance.submit();
    http.expectOne('/api/ask').flush(reply);
    return fixture;
  };

  it('shows a claim with its source quote', async () => {
    const page = await text(
      ask({
        claims: [{ text: 'Cần Java', passageId: 'p1', quote: 'Need Java', source: 'Backend' }],
        insufficient: false,
      }),
    );
    expect(page).toContain('Cần Java');
    expect(page).toContain('Need Java');
    expect(page).toContain('Backend');
  });

  it('says when there is not enough information', async () => {
    expect(await text(ask({ claims: [], insufficient: true }))).toContain('Chưa đủ căn cứ');
  });
});
