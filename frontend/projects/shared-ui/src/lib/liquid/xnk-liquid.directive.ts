import { Directive } from '@angular/core';

/**
 * Cho bề mặt NỔI tự viết (menu, bảng lệnh, thanh công cụ nổi) dùng kính CSS khi hiệu ứng đang bật.
 * Không dùng cho thẻ, bảng hay biểu mẫu: Apple khuyến nghị không đặt Liquid Glass ở lớp nội dung.
 */
@Directive({ selector: '[xnkLiquid]', host: { class: 'xnk-glass' } })
export class XnkLiquidDirective {}
