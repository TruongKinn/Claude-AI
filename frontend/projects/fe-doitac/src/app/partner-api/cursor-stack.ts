/**
 * Phân trang theo con trỏ: giữ con trỏ các trang trước để quay lại. Cursor null là trang đầu.
 */
export class CursorStack {
  private readonly history: (string | null)[] = [];
  private current: string | null = null;

  get cursor(): string | null {
    return this.current;
  }

  get canGoBack(): boolean {
    return this.history.length > 0;
  }

  next(nextCursor: string): void {
    this.history.push(this.current);
    this.current = nextCursor;
  }

  back(): void {
    if (this.history.length === 0) {
      return;
    }
    this.current = this.history.pop() ?? null;
  }

  reset(): void {
    this.history.length = 0;
    this.current = null;
  }
}
