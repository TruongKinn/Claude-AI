import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopbarComponent } from 'shared-ui';
import { SHIPMENTS } from '../data/xnk-dummy-data';

@Component({
  selector: 'xnk-shipments-page',
  imports: [RouterLink, TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .sub {
      margin: 0 0 var(--xnk-space-6);
      color: var(--xnk-text-muted);
    }
    .table-wrap {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--xnk-text-base);
    }
    th,
    td {
      text-align: left;
      padding: 12px 16px;
      border-top: 1px solid var(--xnk-rule);
      white-space: nowrap;
    }
    th {
      border-top: 0;
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
      background: #f6f9f8;
    }
    .code {
      font-weight: 500;
      color: var(--xnk-harbor);
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Lô hàng']" />

    <h1 class="page-title">Lô hàng</h1>
    <p class="sub">Theo dõi lô hàng từ lúc đi đến khi nhập kho.</p>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Mã lô hàng</th>
            <th scope="col">Đối tác</th>
            <th scope="col">Tuyến</th>
            <th scope="col">Dự kiến</th>
            <th scope="col">Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          @for (s of shipments; track s.code) {
            <tr>
              <td>
                <a class="code xnk-num" [routerLink]="['/lo-hang', s.code]">{{ s.code }}</a>
              </td>
              <td>{{ s.partner }}</td>
              <td>{{ s.route }}</td>
              <td class="xnk-num">{{ s.eta }}</td>
              <td><span class="xnk-status" [class]="'xnk-status xnk-status--' + s.tone">{{ s.status }}</span></td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ShipmentsPageComponent {
  readonly shipments = SHIPMENTS;
}
