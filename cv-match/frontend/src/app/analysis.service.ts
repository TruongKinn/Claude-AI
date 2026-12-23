import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Importance = 'MUST' | 'NICE';
export type Status = 'MET' | 'UNPROVEN' | 'MISSING';

export interface SkillResult {
  skill: string;
  importance: Importance;
  status: Status;
  jdQuote: string;
  cvQuote: string | null;
}

export interface Analysis {
  score: number;
  skills: SkillResult[];
  suggestions: string[];
  usage: {
    millis: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number | null;
  };
}

export const MAX_PDF_BYTES = 5 * 1024 * 1024;

export function errorMessage(error: HttpErrorResponse): string {
  return error.error?.message ?? 'Không kết nối được máy chủ.';
}

@Injectable({ providedIn: 'root' })
export class AnalysisService {
  private readonly http = inject(HttpClient);

  analyze(cv: File, jd: string): Observable<Analysis> {
    const form = new FormData();
    form.append('cv', cv);
    form.append('jd', jd);
    return this.http.post<Analysis>('/api/analyses', form);
  }
}
