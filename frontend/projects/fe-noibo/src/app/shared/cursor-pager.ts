/**
 * Phân trang theo con trỏ (api-conventions mục 4): giữ ngăn xếp con trỏ của các trang trước để quay lại.
 * Cursor null là trang đầu. Gọi reset() khi bộ lọc đổi.
 */
export class CursorPager {
  private readonly history: (string | null)[] = [];
  private current: string | null = null;

  /** Con trỏ cần gửi cho trang hiện tại (null là trang đầu). */
  get cursor(): string | null {
    return this.current;
  }

  get hasPrevious(): boolean {
    return this.history.length > 0;
  }

  reset(): void {
    this.history.length = 0;
    this.current = null;
  }

  /** Chuyển sang trang sau bằng nextCursor của phản hồi hiện tại. Trả về con trỏ cần tải. */
  next(nextCursor: string): string {
    this.history.push(this.current);
    this.current = nextCursor;
    return nextCursor;
  }

  /** Quay về trang trước. Trả về con trỏ cần tải (null nếu là trang đầu). */
  previous(): string | null {
    this.current = this.history.pop() ?? null;
    return this.current;
  }
}
