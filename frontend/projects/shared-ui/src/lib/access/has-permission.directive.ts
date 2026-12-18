import { Directive, Input, TemplateRef, ViewContainerRef, effect, inject } from '@angular/core';
import { AccessContextStore } from './access-context.store';

/**
 * Hiển thị phần tử khi người dùng có quyền: *xnkHasPermission="'order:approve'".
 * Nhiều quyền: *xnkHasPermission="['a', 'b']" với [match]="'any'" (mặc định 'all').
 * Chỉ ẩn giao diện; backend vẫn chặn thao tác.
 * Dùng @Input thay vì input(): Angular JIT (kiểm thử) không nhận diện input() signal.
 */
@Directive({ selector: '[xnkHasPermission]' })
export class HasPermissionDirective {
  private readonly store = inject(AccessContextStore);
  private readonly template = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);

  private required: string | readonly string[] | null = null;
  private matchMode: 'all' | 'any' = 'all';
  private rendered = false;

  @Input({ required: true })
  set xnkHasPermission(value: string | readonly string[]) {
    this.required = value;
    this.update();
  }

  @Input()
  set match(value: 'all' | 'any') {
    this.matchMode = value;
    this.update();
  }

  constructor() {
    // Khi /me được nạp hoặc đổi, tính lại hiển thị.
    effect(() => {
      this.store.user();
      this.update();
    });
  }

  private update(): void {
    if (this.required === null) {
      return;
    }
    const list = typeof this.required === 'string' ? [this.required] : this.required;
    const allowed =
      this.matchMode === 'any' ? this.store.hasAnyPermission(list) : this.store.hasAllPermissions(list);
    if (allowed && !this.rendered) {
      this.viewContainer.createEmbeddedView(this.template);
      this.rendered = true;
    } else if (!allowed && this.rendered) {
      this.viewContainer.clear();
      this.rendered = false;
    }
  }
}
