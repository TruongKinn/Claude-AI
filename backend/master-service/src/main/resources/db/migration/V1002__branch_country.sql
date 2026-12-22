-- Thị trường của chi nhánh (ISO 3166-1 alpha-2), dùng để giao bước quy trình và tính lịch làm việc.
ALTER TABLE branch ADD COLUMN country_code char(2) NOT NULL DEFAULT 'VN';
