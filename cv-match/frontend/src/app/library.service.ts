import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface Job {
  id: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface Answer {
  claims: { text: string; passageId: string; quote: string; source: string }[];
  insufficient: boolean;
}

@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly http = inject(HttpClient);

  jobs(): Observable<Job[]> {
    return this.http.get<Job[]>('/api/jobs');
  }

  add(title: string, content: string): Observable<Job> {
    return this.http.post<Job>('/api/jobs', { title, content });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/jobs/${id}`);
  }

  ask(question: string, cv: File | null): Observable<Answer> {
    const form = new FormData();
    form.append('question', question);
    if (cv) {
      form.append('cv', cv);
    }
    return this.http.post<Answer>('/api/ask', form);
  }
}
