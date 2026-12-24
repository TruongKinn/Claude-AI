import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { MAX_PDF_BYTES, errorMessage } from './analysis.service';
import { Answer, LibraryService } from './library.service';

@Component({
  selector: 'app-ask',
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzInputModule],
  template: `
    <form class="panel" (ngSubmit)="submit()">
      <input
        nz-input
        name="question"
        maxlength="1000"
        placeholder="Ví dụ: Các tin backend hay yêu cầu gì?"
        [ngModel]="question()"
        (ngModelChange)="question.set($event)"
      />
      <label
        >CV (tùy chọn, không được lưu, sẽ gửi tới nhà cung cấp AI)
        <input type="file" accept=".pdf" (change)="pick($event)"
      /></label>
      <button
        nz-button
        nzType="primary"
        type="submit"
        [nzLoading]="loading()"
        [disabled]="!question().trim()"
      >
        Hỏi
      </button>
    </form>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="error()" />
    }
    @if (answer(); as a) {
      @if (a.insufficient) {
        <nz-alert
          nzType="warning"
          nzShowIcon
          nzMessage="Chưa đủ căn cứ trong kho tin để trả lời."
        />
      }
      @for (claim of a.claims; track $index) {
        <div class="panel">
          <p>{{ claim.text }}</p>
          <blockquote>“{{ claim.quote }}” — {{ claim.source }}</blockquote>
        </div>
      }
    }
  `,
})
export class AskComponent {
  private readonly library = inject(LibraryService);

  readonly question = signal('');
  readonly cv = signal<File | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly answer = signal<Answer | null>(null);

  pick(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const tooBig = !!file && file.size > MAX_PDF_BYTES;
    this.error.set(tooBig ? 'File CV vượt quá 5 MB.' : '');
    this.cv.set(tooBig ? null : file);
  }

  submit(): void {
    if (!this.question().trim()) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.answer.set(null);
    this.library.ask(this.question(), this.cv()).subscribe({
      next: (answer) => {
        this.answer.set(answer);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(errorMessage(error));
        this.loading.set(false);
      },
    });
  }
}
