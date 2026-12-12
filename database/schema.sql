-- Teacher Subject Selection Portal - Supabase PostgreSQL schema
-- Run this file in Supabase SQL Editor. Review RLS policies before production launch.
create extension if not exists pgcrypto;

create table if not exists public.allowed_email_domains (
  domain text primary key check (domain = lower(domain) and position('@' in domain) = 0)
);
create table if not exists public.allowed_teachers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  teacher_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  admin_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_otps_email_created_idx on public.email_otps(email, created_at desc);

create table if not exists public.semesters (
  id smallint primary key,
  name text not null unique,
  display_order smallint not null unique
);
insert into public.semesters(id,name,display_order) values
 (2,'2nd Semester',2),(4,'4th Semester',4),(6,'6th Semester',6)
on conflict (id) do update set name=excluded.name, display_order=excluded.display_order;

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  semester_id smallint not null references public.semesters(id),
  subject_code text,
  category text,
  subject_name text not null,
  subject_type text not null check (subject_type in ('Theory','Practical')),
  credits numeric(3,1),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (semester_id, subject_name, subject_type)
);

insert into public.subjects(semester_id,subject_code,category,subject_name,subject_type,credits,display_order) values
(2,null,null,'Mathematics-IIA','Theory',4,1),
(2,null,'CS-Core (CC-UMA)','Introduction to Data Science','Theory',3,2),
(2,null,'Engineering Science','Engineering Mechanics','Theory',3,3),
(2,null,'CS-Core','Problem Solving Using Data Structures','Theory',3,4),
(2,null,'Engineering Science','Basic Electrical & Electronics Engineering','Theory',4,5),
(2,null,'CS-Core','Problem Solving Using Data Structures Lab','Practical',1.5,1),
(4,null,'Basic Science','Mathematics-IV (Probability and Statistics)','Theory',3,1),
(4,null,'CS-Core','Computer Organization and Architecture','Theory',3,2),
(4,null,'CS-Core','Database Management System','Theory',3,3),
(4,null,'CS-Core','Design and Analysis of Algorithms','Theory',3,4),
(4,null,'CS-Core','Operating Systems','Theory',3,5),
(4,null,'CS-AI-Core','Introduction to Artificial Intelligence','Theory',3,6),
(4,null,'CS-Core','Database Management System Lab','Practical',1.5,1),
(4,null,'CS-Core','Assembly Language Programming Lab','Practical',2,2),
(4,null,'CS-Core','Operating Systems Lab','Practical',2,3),
(6,'TIU-UMA-T302',null,'Operations Research and Optimization Techniques','Theory',3,1),
(6,'TIU-UCS-T304',null,'Computer Networks','Theory',3,2),
(6,'TIU-UCS-T314',null,'Software Engineering','Theory',3,3),
(6,'TIU-UCS-E322',null,'ELECTIVE-I: Web Technology','Theory',3,4),
(6,'TIU-UCS-T320',null,'Compiler Design','Theory',3,5),
(6,'TIU-UCS-E418B',null,'Data Warehousing and Data Mining','Theory',3,6),
(6,'TIU-UCS-E418',null,'Natural Language Processing (NLP) and its Applications','Theory',3,7),
(6,'TIU-UCS-E420',null,'Bioinformatics','Theory',3,8),
(6,'TIU-UCS-E422',null,'Distributed Operating System','Theory',3,9),
(6,'ECE','ECE','Object Oriented Programming','Theory',null,10),
(6,'TIU-UCS-L320',null,'Compiler Design Lab','Practical',1.5,1),
(6,'TIU-UCS-L384',null,'Software Engineering Lab','Practical',1.5,2),
(6,'TIU-UCS-L322',null,'ELECTIVE-I Lab: Web Technology Lab','Practical',1.5,3),
(6,'TIU-UCS-L394',null,'Computer Networks Lab','Practical',1.5,4),
(6,'ECE','ECE','Object Oriented Programming Lab','Practical',null,5)
on conflict (semester_id,subject_name,subject_type) do update set
 subject_code=excluded.subject_code, category=excluded.category, credits=excluded.credits,
 display_order=excluded.display_order, is_active=true;

create table if not exists public.teacher_submissions (
  id uuid primary key default gen_random_uuid(),
  teacher_email text not null,
  designation text not null check (designation in ('Assistant Professor','Technical Assistant')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'submitted' check (status in ('submitted','withdrawn'))
);
create table if not exists public.submission_subjects (
  submission_id uuid not null references public.teacher_submissions(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  primary key (submission_id, subject_id)
);
create index if not exists teacher_submissions_email_idx on public.teacher_submissions(teacher_email);
create index if not exists submission_subjects_subject_idx on public.submission_subjects(subject_id);

-- All application data access is performed by Netlify Functions using the service-role key.
-- Do not expose the service-role key to the browser. Enable RLS and deny anonymous/authenticated direct access.
alter table public.allowed_email_domains enable row level security;
alter table public.allowed_teachers enable row level security;
alter table public.admins enable row level security;
alter table public.email_otps enable row level security;
alter table public.semesters enable row level security;
alter table public.subjects enable row level security;
alter table public.teacher_submissions enable row level security;
alter table public.submission_subjects enable row level security;
