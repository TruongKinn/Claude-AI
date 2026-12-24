import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { Analysis, AnalysisService, MAX_PDF_BYTES, Status, errorMessage } from './analysis.service';

@Component({
  selector: 'app-analyze',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCollapseModule,
    NzIconModule,
    NzInputModule,
    NzProgressModule,
    NzTagModule,
    NzUploadModule,
  ],
  templateUrl: './analyze.html',
})
export class AnalyzeComponent {
  private readonly service = inject(AnalysisService);

  readonly file = signal<File | null>(null);
  readonly jd = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly result = signal<Analysis | null>(null);
  readonly ready = computed(() => !!this.file() && !!this.jd().trim());

  readonly percent = (value: number): string => `${value}%`;

  readonly labels: Record<Status, { text: string; color: string }> = {
    MET: { text: 'Có', color: 'green' },
    UNPROVEN: { text: 'Chưa chứng minh', color: 'orange' },
    MISSING: { text: 'Thiếu', color: 'red' },
  };

  readonly beforeUpload = (file: NzUploadFile): boolean => {
    this.selectFile(file as unknown as File);
    return false;
  };

  selectFile(file: File): void {
    if (file.size > MAX_PDF_BYTES) {
      this.file.set(null);
      this.error.set('File CV vượt quá 5 MB.');
      return;
    }
    this.error.set('');
    this.file.set(file);
  }

  submit(): void {
    const file = this.file();
    if (!file || !this.ready()) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.result.set(null);
    this.service.analyze(file, this.jd()).subscribe({
      next: (analysis) => {
        this.result.set(analysis);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(errorMessage(error));
        this.loading.set(false);
      },
    });
  }
}
