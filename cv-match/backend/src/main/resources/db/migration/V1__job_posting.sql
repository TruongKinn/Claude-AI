create table job_posting (
    id uuid primary key,
    title varchar(200) not null,
    content text not null,
    content_hash char(64) not null unique,
    created_at timestamptz not null
);
