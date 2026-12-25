import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Chứng từ mẫu (fixture-logistics.api.ts). CT-0001 và CT-0002 do USER_TK_HN lập, người dùng kiểm thử không lập cái nào. */
const NHAP = '/documents/70000000-0000-4000-8000-000000000001';
const CHO_DUYET = '/documents/70000000-0000-4000-8000-000000000002';
const BI_TU_CHOI = '/documents/70000000-0000-4000-8000-000000000003';
const USER_TK_HN = '20000000-0000-4000-8000-000000000003';

const MAX_BYTES = 20 * 1024 * 1024;

const row = (scope: Page | Locator, text: string) => scope.getByRole('row').filter({ hasText: text });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const timeline = (dialog: Locator) => dialog.getByRole('region', { name: 'Dòng thời gian' });
const statusOf = (dialog: Locator) => dialog.getByRole('banner');

async function chon(page: Page, select: Locator, title: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${title}"]`).click();
}

/** Biểu mẫu và chi tiết đều mở trong modal đè lên danh sách; đóng modal để về danh sách mà không tải lại trang. */
async function dongVaMo(page: Page, no: string): Promise<Locator> {
  await button(page.getByRole('dialog'), 'Close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await row(page, no).getByRole('link', { name: 'Xem chứng từ' }).click();
  return page.getByRole('dialog');
}

const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 kiem thu') });

for (const role of rolesWith('document:read')) {
  test.describe(`Chứng từ: nút theo quyền của ${role}`, () => {
    test('danh sách', async ({ page, vaoVai }) => {
      await vaoVai(role, '/documents');
      await expect(row(page, 'CT-2026-0001')).toContainText('Hóa đơn thương mại');
      await expect(row(page, 'CT-2026-0002')).toContainText('Chờ duyệt');
      await expect(row(page, 'CT-2026-0003')).toContainText('Bị từ chối');
      await expect(page.getByRole('link', { name: 'Xem chứng từ' })).toHaveCount(3);
      await expect(page.getByRole('link', { name: 'Tạo chứng từ' })).toHaveCount(can(role, 'document:create') ? 1 : 0);
      await expect(row(page, 'CT-2026-0001').getByRole('link', { name: 'Sửa chứng từ' })).toHaveCount(
        can(role, 'document:update') ? 1 : 0,
      );
      await expect(row(page, 'CT-2026-0002').getByRole('link', { name: 'Sửa chứng từ' })).toHaveCount(0);
    });

    test('chi tiết ở từng trạng thái', async ({ page, vaoVai }) => {
      const kiemNut = async (
        dialog: Locator,
        expected: { sua: boolean; nop: boolean; duyet: boolean },
      ): Promise<void> => {
        await expect(dialog.getByRole('link', { name: 'Sửa và tải tệp' })).toHaveCount(expected.sua ? 1 : 0);
        await expect(button(dialog, 'Nộp duyệt')).toHaveCount(expected.nop ? 1 : 0);
        await expect(button(dialog, 'Duyệt')).toHaveCount(expected.duyet ? 1 : 0);
        await expect(button(dialog, 'Từ chối')).toHaveCount(expected.duyet ? 1 : 0);
      };
      const update = can(role, 'document:update');

      await vaoVai(role, NHAP);
      let dialog = page.getByRole('dialog');
      await expect(statusOf(dialog)).toContainText('Nháp');
      await expect(dialog.getByText('Chưa có tệp đính kèm.')).toBeVisible();
      // Chưa có tệp nên không ai nộp được.
      await kiemNut(dialog, { sua: update, nop: false, duyet: false });

      dialog = await dongVaMo(page, 'CT-2026-0002');
      await expect(statusOf(dialog)).toContainText('Chờ duyệt');
      await kiemNut(dialog, { sua: false, nop: false, duyet: can(role, 'document:approve') });
      await expect(button(row(dialog, 'packing-list.pdf'), 'Tải về')).toHaveCount(can(role, 'document:download') ? 1 : 0);

      dialog = await dongVaMo(page, 'CT-2026-0003');
      await expect(statusOf(dialog)).toContainText('Bị từ chối');
      await expect(dialog.getByText('Thiếu số container trên vận đơn')).toBeVisible();
      await kiemNut(dialog, { sua: update, nop: can(role, 'document:submit'), duyet: false });
    });
  });
}

const [NGUOI_LAP] = rolesWith('document:create', 'document:update', 'document:submit');
const NGUOI_DUYET = rolesWith('document:approve');

test.describe('Chứng từ: danh sách', () => {
  test('lọc theo trạng thái và loại, rồi xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents');
    const selects = page.locator('xnk-filter-bar nz-select');
    const links = page.getByRole('link', { name: 'Xem chứng từ' });

    await chon(page, selects.first(), 'Chờ duyệt');
    await button(page, 'Lọc').click();
    await expect(links).toHaveCount(1);
    await expect(row(page, 'CT-2026-0002')).toBeVisible();

    await chon(page, selects.last(), 'Tờ khai hải quan');
    await button(page, 'Lọc').click();
    await expect(page.getByText('Không có chứng từ phù hợp.')).toBeVisible();

    await button(page, 'Xóa lọc').click();
    await expect(links).toHaveCount(3);
  });

  test('nhận bộ lọc trạng thái từ đường dẫn', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents?status=REJECTED');
    await expect(row(page, 'CT-2026-0003')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem chứng từ' })).toHaveCount(1);
  });

  test('mã chứng từ không tồn tại thì báo lỗi', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents/khong-co');
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Không tải được chứng từ. Thử lại sau.');
  });
});

test.describe('Chứng từ: lập và sửa', () => {
  test('thiếu đơn hàng thì chưa tạo được, chỉ chọn được đơn đã duyệt', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents/new');
    const dialog = page.getByRole('dialog');
    await expect(button(dialog, 'Tạo chứng từ nháp')).toBeDisabled();
    await dialog.locator('nz-select[formcontrolname="orderId"]').click();
    await expect(page.locator('.ant-select-item-option')).toHaveCount(1);
    await expect(page.locator('.ant-select-item-option')).toContainText('DH-2026-0001');
  });

  test('tạo chứng từ nháp rồi chuyển sang bước tải tệp', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents');
    await page.getByRole('link', { name: 'Tạo chứng từ' }).click();
    const dialog = page.getByRole('dialog');
    await chon(page, dialog.locator('nz-select[formcontrolname="type"]'), 'Phiếu đóng gói');
    await dialog.locator('nz-select[formcontrolname="orderId"]').click();
    await page.locator('.ant-select-item-option', { hasText: 'DH-2026-0001' }).click();
    await dialog.getByLabel('Ghi chú').fill('Lập bởi kiểm thử');
    await expect(button(dialog, 'Tạo chứng từ nháp')).toBeEnabled();
    await button(dialog, 'Tạo chứng từ nháp').click();

    await expect(page.getByText('Đã tạo chứng từ nháp. Tải tệp đính kèm rồi nộp.')).toBeVisible();
    await expect(page).toHaveURL(/\/documents\/[^/]+\/edit$/);
    const chiTiet = await dongVaMo(page, 'CT-2026-0004');
    await expect(statusOf(chiTiet)).toContainText('Nháp');
    await expect(chiTiet.getByText('Lập bởi kiểm thử')).toBeVisible();
    await expect(timeline(chiTiet).getByText('Nháp', { exact: true })).toBeVisible();
  });

  test('chọn đơn hàng thì chọn được lô hàng của đơn đó', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents/new');
    const dialog = page.getByRole('dialog');
    await dialog.locator('nz-select[formcontrolname="orderId"]').click();
    await page.locator('.ant-select-item-option', { hasText: 'DH-2026-0001' }).click();
    await dialog.locator('nz-select[formcontrolname="shipmentId"]').click();
    await expect(page.locator('.ant-select-item-option[title="LH-2026-0001"]')).toBeVisible();
    await expect(page.locator('.ant-select-item-option[title="LH-2026-0003"]')).toBeVisible();
    // LH-2026-0002 thuộc đơn khác.
    await expect(page.locator('.ant-select-item-option[title="LH-2026-0002"]')).toHaveCount(0);
  });

  test('sửa ghi chú, tải tệp sạch, nộp duyệt', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, '/documents');
    await row(page, 'CT-2026-0001').getByRole('link', { name: 'Sửa chứng từ' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Ghi chú').fill('Bản sửa lần 1');
    await button(form, 'Lưu thay đổi').click();
    await expect(page.getByText('Đã lưu chứng từ.')).toBeVisible();

    await form.getByLabel('Chọn tệp đính kèm').setInputFiles(pdf('hoa-don.pdf'));
    await expect(page.getByText('Đã nhận tệp. Đang quét.')).toBeVisible();
    await button(form, 'Làm mới trạng thái quét').click();
    await expect(row(form, 'hoa-don.pdf')).toContainText('Đã quét, sạch');

    const dialog = await dongVaMo(page, 'CT-2026-0001');
    await expect(dialog.getByText('Bản sửa lần 1')).toBeVisible();
    await button(dialog, 'Nộp duyệt').click();
    await expect(page.getByText('Đã nộp chứng từ.')).toBeVisible();
    await expect(statusOf(dialog)).toContainText('Chờ duyệt');
    await expect(timeline(dialog).locator('.xnk-timeline__label')).toHaveText(['Chờ duyệt']);
    await expect(button(dialog, 'Nộp duyệt')).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: 'Sửa và tải tệp' })).toHaveCount(0);
  });

  test('có tệp nhiễm mã độc thì không nộp và không tải về được', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, `${NHAP}/edit`);
    const form = page.getByRole('dialog');
    const chonTep = form.getByLabel('Chọn tệp đính kèm');
    await chonTep.setInputFiles(pdf('sach.pdf'));
    await expect(row(form, 'sach.pdf')).toContainText('Đã quét, sạch');
    await chonTep.setInputFiles(pdf('eicar.pdf'));
    await expect(row(form, 'eicar.pdf')).toContainText('Nhiễm mã độc');

    const dialog = await dongVaMo(page, 'CT-2026-0001');
    await expect(dialog.getByText('Chưa nộp được: còn tệp đang quét hoặc nhiễm mã độc.')).toBeVisible();
    await expect(button(dialog, 'Nộp duyệt')).toHaveCount(0);
    await expect(button(row(dialog, 'sach.pdf'), 'Tải về')).toBeVisible();
    await expect(row(dialog, 'eicar.pdf')).toContainText('Nhiễm mã độc');
    await expect(button(row(dialog, 'eicar.pdf'), 'Tải về')).toHaveCount(0);
  });

  test('từ chối tệp sai loại, tệp rỗng và tệp quá 20 MB', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, `${NHAP}/edit`);
    const form = page.getByRole('dialog');
    const cases = [
      { file: { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }, error: 'Loại tệp không được phép. Chỉ nhận PDF, XLSX và ảnh.' },
      { file: { ...pdf('rong.pdf'), buffer: Buffer.alloc(0) }, error: 'Tệp rỗng.' },
      { file: { ...pdf('to.pdf'), buffer: Buffer.alloc(MAX_BYTES + 1) }, error: 'Tệp vượt quá 20 MB.' },
    ];
    for (const { file, error } of cases) {
      await form.getByLabel('Chọn tệp đính kèm').setInputFiles(file);
      await expect(form.getByRole('alert')).toHaveText(error);
      await expect(row(form, file.name)).toHaveCount(0);
    }
    await expect(form.getByText('Chưa có tệp đính kèm.')).toBeVisible();
  });

  test('chứng từ đang chờ duyệt thì biểu mẫu sửa bị khóa', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, `${CHO_DUYET}/edit`);
    const form = page.getByRole('dialog');
    await expect(form.getByText('Chứng từ này không sửa được ở trạng thái hiện tại.')).toBeVisible();
    await expect(form.getByLabel('Ghi chú')).toBeDisabled();
    await expect(form.getByLabel('Chọn tệp đính kèm')).toBeDisabled();
    await expect(button(form, 'Lưu thay đổi')).toBeDisabled();
  });

  test('nộp lại chứng từ bị từ chối thì tăng phiên bản', async ({ page, vaoVai }) => {
    await vaoVai(NGUOI_LAP, BI_TU_CHOI);
    const dialog = page.getByRole('dialog');
    const phienBan = dialog.locator('dt', { hasText: 'Phiên bản' }).locator('xpath=following-sibling::dd[1]');
    await expect(phienBan).toHaveText('1');
    await button(dialog, 'Nộp duyệt').click();
    await expect(statusOf(dialog)).toContainText('Chờ duyệt');
    await expect(phienBan).toHaveText('2');
  });
});

for (const role of NGUOI_DUYET) {
  test.describe(`Chứng từ: duyệt bởi ${role}`, () => {
    test('duyệt sau khi xác nhận', async ({ page, vaoVai }) => {
      await vaoVai(role, CHO_DUYET);
      const dialog = page.getByRole('dialog').filter({ hasText: 'Chi tiết chứng từ' });
      const confirm = page.locator('.ant-modal-confirm');

      await button(dialog, 'Duyệt').click();
      await expect(confirm).toContainText('Duyệt chứng từ này?');
      await button(confirm, 'Hủy').click();
      await expect(confirm).toHaveCount(0);
      await expect(statusOf(dialog)).toContainText('Chờ duyệt');

      await button(dialog, 'Duyệt').click();
      await button(confirm, 'Duyệt').click();
      await expect(page.getByText('Đã duyệt chứng từ.')).toBeVisible();
      await expect(statusOf(dialog)).toContainText('Đã duyệt');
      await expect(timeline(dialog).locator('.xnk-timeline__label')).toHaveText(['Đã duyệt']);
      await expect(button(dialog, 'Duyệt')).toHaveCount(0);
      await expect(button(dialog, 'Từ chối')).toHaveCount(0);
    });

    test('từ chối phải có lý do, lý do hiện ở chi tiết và dòng thời gian', async ({ page, vaoVai }) => {
      await vaoVai(role, CHO_DUYET);
      const dialog = page.getByRole('dialog');
      await button(dialog, 'Từ chối').click();
      await button(dialog, 'Xác nhận từ chối').click();
      await expect(dialog.getByRole('alert')).toHaveText('Nhập lý do từ chối.');
      await expect(statusOf(dialog)).toContainText('Chờ duyệt');

      await dialog.getByLabel('Lý do từ chối').fill('Sai trọng lượng');
      await button(dialog, 'Xác nhận từ chối').click();
      await expect(page.getByText('Đã từ chối chứng từ.')).toBeVisible();
      await expect(statusOf(dialog)).toContainText('Bị từ chối');
      await expect(dialog.getByText('Lý do từ chối gần nhất: Sai trọng lượng')).toBeVisible();
      await expect(timeline(dialog).locator('.xnk-timeline__label')).toHaveText(['Bị từ chối · Sai trọng lượng']);
    });

    test('không tự duyệt chứng từ do mình lập', async ({ page, vaoVai }) => {
      await vaoVai(role, CHO_DUYET, { id: USER_TK_HN });
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Bạn là người lập hoặc nộp chứng từ này, nên không được tự duyệt.')).toBeVisible();
      await expect(button(dialog, 'Duyệt')).toHaveCount(0);
      await expect(button(dialog, 'Từ chối')).toHaveCount(0);
    });
  });
}

test('lý do từ chối chỉ có khoảng trắng thì báo lỗi, không im lặng', async ({ page, vaoVai }) => {
  await vaoVai(NGUOI_DUYET[0], CHO_DUYET);
  const dialog = page.getByRole('dialog');
  await button(dialog, 'Từ chối').click();
  await dialog.getByLabel('Lý do từ chối').fill('   ');
  await button(dialog, 'Xác nhận từ chối').click();
  await expect(statusOf(dialog)).toContainText('Chờ duyệt');
  await expect(dialog.getByRole('alert')).toHaveText('Nhập lý do từ chối.');
});

test('tải tệp đã quét sạch thì mở liên kết tải ở thẻ mới', async ({ page, context, vaoVai }) => {
  await vaoVai(rolesWith('document:download')[0], CHO_DUYET);
  const newTab = context.waitForEvent('page');
  await button(row(page.getByRole('dialog'), 'packing-list.pdf'), 'Tải về').click();
  // Dữ liệu mẫu trả about:blank kèm mã tệp thay cho URL ký trước.
  await expect.poll(async () => (await newTab).url()).toContain('71000000-0000-4000-8000-000000000001');
});
