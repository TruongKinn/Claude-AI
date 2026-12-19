import { xnkT } from 'shared-ui';
import type { DocumentCheckState } from '../logistics.models';

export function documentCheckStateLabel(state: DocumentCheckState): string {
  switch (state) {
    case 'MISSING': return xnkT('Thiếu');
    case 'REJECTED': return xnkT('Bị từ chối');
    case 'DRAFT': return xnkT('Nháp');
    case 'SUBMITTED': return xnkT('Chờ duyệt');
    case 'APPROVED': return xnkT('Đã duyệt');
  }
}

