import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';

export interface BranchOption {
  id: string;
  name: string;
}

/**
 * Chọn chi nhánh đang làm việc. Chỉ có một chi nhánh thì khóa lựa chọn.
 * Danh sách chi nhánh lấy từ quyền và phạm vi của người dùng (scopes.branchIds).
 */
@Component({
  selector: 'xnk-branch-switcher',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      style="min-width: 200px"
      [ngModel]="value()"
      (ngModelChange)="branchChange.emit($event)"
      [nzOptions]="options()"
      [nzDisabled]="options().length < 2"
      nzPlaceHolder="Chi nhánh"
      aria-label="Branch"
    />
  `,
})
export class BranchSwitcherComponent {
  readonly branches = input<readonly BranchOption[]>([]);
  readonly value = input<string | null>(null);
  readonly branchChange = output<string>();

  readonly options = computed(() => this.branches().map((b) => ({ label: b.name, value: b.id })));
}
