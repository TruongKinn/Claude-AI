import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { errorMessage } from './analysis.service';
import { Job, LibraryService } from './library.service';

@Component({
  selector: 'app-jobs',
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzInputModule],
  template: `
    <form class="panel" (ngSubmit)="save()">
      <input
        nz-input
        name="title"
        maxlength="200"
        placeholder="Tiêu đề"
        [ngModel]="title()"
        (ngModelChange)="title.set($event)"
      />
      <textarea
        nz-input
        name="content"
        rows="6"
        maxlength="20000"
        placeholder="Nội dung tin"
        [ngModel]="content()"
        (ngModelChange)="content.set($event)"
      ></textarea>
      <button
        nz-button
        nzType="primary"
        type="submit"
        [disabled]="!title().trim() || !content().trim()"
      >
        Lưu tin
      </button>
    </form>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="error()" />
    }
    @for (job of jobs(); track job.id) {
      <div class="panel row">
        <span>{{ job.title }}</span>
        <button nz-button nzDanger type="button" (click)="remove(job.id)">Xóa</button>
      </div>
    } @empty {
      <p>Chưa có tin nào.</p>
    }
  `,
})
export class JobsComponent implements OnInit {
  private readonly library = inject(LibraryService);

  readonly jobs = signal<Job[]>([]);
  readonly title = signal('');
  readonly content = signal('');
  readonly error = signal('');

  private readonly fail = (error: HttpErrorResponse) => this.error.set(errorMessage(error));

  ngOnInit(): void {
    this.load();
  }

  save(): void {
    this.error.set('');
    this.library.add(this.title(), this.content()).subscribe({
      next: () => {
        this.title.set('');
        this.content.set('');
        this.load();
      },
      error: this.fail,
    });
  }

  remove(id: string): void {
    this.error.set('');
    this.library.remove(id).subscribe({ next: () => this.load(), error: this.fail });
  }

  private load(): void {
    this.library.jobs().subscribe({ next: (jobs) => this.jobs.set(jobs), error: this.fail });
  }
}
