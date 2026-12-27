import { NgComponentOutlet } from '@angular/common';
import { Component, OnInit, Type, inject, signal } from '@angular/core';
import { ActivatedRoute, Route, Router } from '@angular/router';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { permissionGuard, XnkI18n } from 'shared-ui';

type Loader = () => Promise<Type<unknown>>;

/**
 * Route mở biểu mẫu thêm hoặc sửa trong modal đè lên danh sách.
 * Danh sách hiện ở nền; đóng hoặc lưu xong biểu mẫu điều hướng về route danh sách nên danh sách tải lại.
 * Thông số trên đường dẫn (ví dụ :id) được chuyển thành input của biểu mẫu.
 */
@Component({
  selector: 'xnk-form-modal',
  imports: [NgComponentOutlet, NzModalModule],
  template: `
    @if (list(); as listCmp) {
      <ng-container *ngComponentOutlet="listCmp" />
    }
    @if (form(); as formCmp) {
      <nz-modal
       nzVisible
        nzClassName="xnk-form-modal"
        [nzTitle]="i18n.t(title)"
        [nzFooter]="null"
        [nzWidth]="width"
        [nzMaskClosable]="false"
        [nzCentered]="false"
        (nzOnCancel)="close()"
      >
        <ng-container *nzModalContent>
          <ng-container *ngComponentOutlet="formCmp; inputs: params" />
        </ng-container>
      </nz-modal>
    }
  `,
})
export class FormModalComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly list = signal<Type<unknown> | null>(null);
  protected readonly form = signal<Type<unknown> | null>(null);
  protected readonly title = (this.route.snapshot.title as string | undefined) ?? '';
  protected readonly width = (this.route.snapshot.data['modalWidth'] as number | undefined) ?? 760;
  protected readonly params: Record<string, unknown> = { ...this.route.snapshot.params };
  private readonly listPath = this.route.snapshot.data['listPath'] as string;

  async ngOnInit(): Promise<void> {
    const listLoader = this.route.snapshot.data['listLoader'] as Loader;
    const formLoader = this.route.snapshot.data['formLoader'] as Loader;
    this.list.set(await listLoader());
    this.form.set(await formLoader());
  }

  protected close(): void {
    void this.router.navigateByUrl(this.listPath);
  }
}

/** Tạo route modal cho biểu mẫu. `perms` là quyền cần có (permissionGuard). */
export function modalRoute(o: {
  path: string;
  title: string;
  perms: string[];
  listPath: string;
  list: Loader;
  form: Loader;
  width?: number;
}): Route {
  return {
    path: o.path,
    component: FormModalComponent,
    title: o.title,
    canActivate: [permissionGuard],
    data: {
      permissions: o.perms,
      listPath: o.listPath,
      listLoader: o.list,
      formLoader: o.form,
      modalWidth: o.width,
    },
  };
}
