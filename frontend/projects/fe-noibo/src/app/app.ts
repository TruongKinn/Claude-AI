import { Component, signal } from '@angular/core';
import { AppShellComponent, IconComponent, NavItem, NavSection, UiLocale } from 'shared-ui';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly locale = signal<UiLocale>('vi');

  // Tạm thời không lọc theo quyền: chưa có đăng nhập Keycloak trong bản xem trước.
  // Khi nối /me, thêm permissions cho từng mục (ví dụ finance:read cho Công nợ).
  readonly navItems: NavItem[] = [
    { label: 'Tổng quan', route: '/', icon: 'overview' },
    { label: 'Chứng từ', route: '/chung-tu', icon: 'document', count: 14 },
    { label: 'Hợp đồng', route: '/hop-dong', icon: 'contract', badge: 'Mới' },
    { label: 'Lô hàng', route: '/lo-hang', icon: 'shipment' },
    { label: 'Công nợ', route: '/cong-no', icon: 'finance' },
    { label: 'Báo cáo', route: '/bao-cao', icon: 'report' },
  ];

  readonly navSections: NavSection[] = [
    {
      label: 'Chi nhánh',
      items: [
        {
          label: 'Hải Phòng',
          route: '/chi-nhanh/hai-phong',
          mark: 'HP',
          children: [
            { label: 'Lô hàng', route: '/chi-nhanh/hai-phong/lo-hang' },
            { label: 'Kho bãi', route: '/chi-nhanh/hai-phong/kho' },
            { label: 'Công nợ', route: '/chi-nhanh/hai-phong/cong-no' },
          ],
        },
        { label: 'TP. Hồ Chí Minh', route: '/chi-nhanh/ho-chi-minh', mark: 'HCM' },
        { label: 'Đà Nẵng', route: '/chi-nhanh/da-nang', mark: 'ĐN' },
      ],
    },
    {
      label: 'Danh mục',
      items: [
        { label: 'Đối tác', route: '/danh-muc/doi-tac', icon: 'partner' },
        { label: 'Sản phẩm', route: '/danh-muc/san-pham', icon: 'product' },
        { label: 'Mã HS và biểu thuế', route: '/danh-muc/ma-hs', icon: 'hash' },
        { label: 'Tỷ giá', route: '/danh-muc/ty-gia', icon: 'rate' },
      ],
    },
  ];
}
