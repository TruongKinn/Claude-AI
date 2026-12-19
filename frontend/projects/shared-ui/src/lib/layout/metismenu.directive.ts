import { AfterViewChecked, Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';
import $ from 'jquery';
import 'metismenu';

/**
 * Gắn MetisMenu (accordion) lên một `ul.metismenu`.
 * Plugin thao tác DOM trực tiếp, nên chỉ khởi tạo lại khi `xnkMetisMenuKey` đổi (nhóm/mục thay đổi theo quyền).
 */
@Directive({
  selector: '[xnkMetisMenu]',
})
export class XnkMetisMenuDirective implements AfterViewChecked, OnDestroy {
  readonly key = input<string>('', { alias: 'xnkMetisMenuKey' });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private applied: string | null = null;

  ngAfterViewChecked(): void {
    const key = this.key();
    if (this.applied === key) {
      return;
    }
    this.dispose();
    $(this.host.nativeElement).metisMenu({ toggle: true });
    this.applied = key;
  }

  ngOnDestroy(): void {
    this.dispose();
  }

  private dispose(): void {
    if (this.applied !== null) {
      $(this.host.nativeElement).metisMenu('dispose');
      this.applied = null;
    }
  }
}
