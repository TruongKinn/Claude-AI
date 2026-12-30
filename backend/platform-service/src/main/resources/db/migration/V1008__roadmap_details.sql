-- V1008: service liên quan, tiêu chí nghiệm thu và file đã sửa của từng việc.
ALTER TABLE platform.roadmap_item
    ADD COLUMN services varchar(200)  NOT NULL DEFAULT '',
    ADD COLUMN criteria varchar(2000),
    ADD COLUMN files    varchar(4000);
