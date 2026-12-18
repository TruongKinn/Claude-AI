import { Component } from '@angular/core';
import { TopbarComponent } from 'shared-ui';

interface Shipment {
  code: string;
  route: string;
  dateLabel: string;
  date: string;
}

@Component({
  selector: 'xnk-partner-shipments',
  imports: [TopbarComponent],
  styles: `
    .columns {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--xnk-space-4);
      align-items: start;
    }
    .card-title {
      margin: 0;
      padding: var(--xnk-space-4) var(--xnk-space-5);
      border-bottom: 1px solid var(--xnk-rule);
      font-size: var(--xnk-text-md);
      font-weight: 600;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .count {
      color: var(--xnk-text-muted);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }
    .list {
      list-style: none;
      margin: 0;
      padding: var(--xnk-space-3);
      display: grid;
      gap: var(--xnk-space-3);
    }
    .shipment {
      border: 1px solid var(--xnk-rule);
      padding: var(--xnk-space-3) var(--xnk-space-4);
    }
    .shipment__code {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .shipment__route {
      margin-top: var(--xnk-space-1);
      color: var(--xnk-text);
    }
    .shipment__date {
      display: flex;
      justify-content: space-between;
      margin-top: var(--xnk-space-2);
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .empty {
      padding: var(--xnk-space-6) var(--xnk-space-4);
      text-align: center;
      color: var(--xnk-text-muted);
      margin: 0;
    }
    @media (max-width: 900px) {
      .columns {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Shipments']" />

    <div class="columns">
      @for (column of columns; track column.title) {
        <section class="xnk-card" [attr.aria-labelledby]="'col-' + column.id">
          <h2 class="card-title" [id]="'col-' + column.id">
            {{ column.title }}
            <span class="count">{{ column.items.length }}</span>
          </h2>
          @if (column.items.length) {
            <ul class="list" [attr.aria-label]="column.title + ' shipments'">
              @for (s of column.items; track s.code) {
                <li class="shipment">
                  <div class="shipment__code">{{ s.code }}</div>
                  <div class="shipment__route">{{ s.route }}</div>
                  <div class="shipment__date">
                    <span>{{ s.dateLabel }}</span>
                    <span>{{ s.date }}</span>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p class="empty">Nothing here</p>
          }
        </section>
      }
    </div>
  `,
})
export class ShipmentsComponent {
  readonly columns: { id: string; title: string; items: Shipment[] }[] = [
    {
      id: 'transit',
      title: 'In transit',
      items: [{ code: 'LH-0873', route: 'Shenzhen → Hai Phong', dateLabel: 'Expected', date: '19 Dec' }],
    },
    { id: 'customs', title: 'Customs', items: [] },
    {
      id: 'received',
      title: 'Received',
      items: [{ code: 'LH-0866', route: 'Busan → Hai Phong', dateLabel: 'Arrived', date: '14 Dec' }],
    },
  ];
}
