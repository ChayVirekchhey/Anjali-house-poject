-- Anjali House Student Information Management System (SIMS)
-- Production Microsoft SQL Server (T-SQL) Equivalent Schema
-- Maps 1:1 with the live SQLite schema in src/server/db.ts

CREATE TABLE roles (
  id INT IDENTITY(1,1) PRIMARY KEY,
  name NVARCHAR(32) NOT NULL UNIQUE,
  description NVARCHAR(255) NOT NULL
);

CREATE TABLE users (
  id INT IDENTITY(1,1) PRIMARY KEY,
  username NVARCHAR(64) NOT NULL UNIQUE,
  email NVARCHAR(160) NOT NULL UNIQUE,
  full_name NVARCHAR(160) NOT NULL,
  full_name_km NVARCHAR(160) NULL,
  password_hash NVARCHAR(255) NOT NULL,
  role NVARCHAR(16) NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'STUDENT')),
  phone NVARCHAR(40) NULL,
  avatar_url NVARCHAR(512) NULL,
  is_active BIT NOT NULL DEFAULT 1,
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE academic_years (
  id INT IDENTITY(1,1) PRIMARY KEY,
  name NVARCHAR(32) NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BIT NOT NULL DEFAULT 0
);

CREATE TABLE teachers (
  id INT IDENTITY(1,1) PRIMARY KEY,
  user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
  teacher_code NVARCHAR(32) NOT NULL UNIQUE,
  full_name NVARCHAR(160) NOT NULL,
  full_name_km NVARCHAR(160) NULL,
  gender NVARCHAR(16) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  subject_specialty NVARCHAR(160) NOT NULL,
  phone NVARCHAR(40) NOT NULL,
  email NVARCHAR(160) NOT NULL,
  status NVARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  joined_date DATE NOT NULL
);

CREATE TABLE classes (
  id INT IDENTITY(1,1) PRIMARY KEY,
  class_code NVARCHAR(32) NOT NULL UNIQUE,
  name NVARCHAR(120) NOT NULL,
  name_km NVARCHAR(120) NOT NULL,
  program NVARCHAR(100) NOT NULL,
  grade_level NVARCHAR(60) NOT NULL,
  teacher_id INT NULL REFERENCES teachers(id) ON DELETE SET NULL,
  academic_year_id INT NULL REFERENCES academic_years(id) ON DELETE SET NULL,
  capacity INT NOT NULL CHECK (capacity > 0),
  room NVARCHAR(60) NULL,
  schedule NVARCHAR(160) NULL,
  status NVARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE students (
  id INT IDENTITY(1,1) PRIMARY KEY,
  student_code NVARCHAR(32) NOT NULL UNIQUE,
  full_name NVARCHAR(160) NOT NULL,
  full_name_km NVARCHAR(160) NULL,
  date_of_birth DATE NOT NULL,
  gender NVARCHAR(16) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  photo_url NVARCHAR(512) NULL,
  class_id INT NULL REFERENCES classes(id) ON DELETE SET NULL,
  guardian_name NVARCHAR(160) NOT NULL,
  guardian_phone NVARCHAR(40) NOT NULL,
  address NVARCHAR(255) NOT NULL,
  enrollment_date DATE NOT NULL,
  registration_status NVARCHAR(16) NOT NULL DEFAULT 'APPROVED' CHECK (registration_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  status NVARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  notes NVARCHAR(MAX) NULL,
  user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
  deleted_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE class_transfers (
  id INT IDENTITY(1,1) PRIMARY KEY,
  student_id INT NOT NULL REFERENCES students(id),
  from_class_id INT NULL REFERENCES classes(id),
  to_class_id INT NOT NULL REFERENCES classes(id),
  effective_date DATE NOT NULL,
  reason NVARCHAR(400) NULL,
  transferred_by INT NULL REFERENCES users(id),
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE subjects (
  id INT IDENTITY(1,1) PRIMARY KEY,
  code NVARCHAR(32) NOT NULL UNIQUE,
  name NVARCHAR(120) NOT NULL,
  name_km NVARCHAR(120) NOT NULL,
  max_score DECIMAL(5,2) NOT NULL DEFAULT 100,
  program NVARCHAR(100) NOT NULL
);

CREATE TABLE attendance (
  id INT IDENTITY(1,1) PRIMARY KEY,
  student_id INT NOT NULL REFERENCES students(id),
  class_id INT NOT NULL REFERENCES classes(id),
  attendance_date DATE NOT NULL,
  session NVARCHAR(16) NOT NULL CHECK (session IN ('MORNING', 'AFTERNOON', 'FULL_DAY')),
  status NVARCHAR(16) NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
  note NVARCHAR(255) NULL,
  recorded_by INT NULL REFERENCES users(id),
  CONSTRAINT uq_attendance_slot UNIQUE (student_id, attendance_date, session)
);

CREATE TABLE grades (
  id INT IDENTITY(1,1) PRIMARY KEY,
  student_id INT NOT NULL REFERENCES students(id),
  class_id INT NOT NULL REFERENCES classes(id),
  subject_id INT NOT NULL REFERENCES subjects(id),
  academic_year_id INT NOT NULL REFERENCES academic_years(id),
  semester NVARCHAR(24) NOT NULL CHECK (semester IN ('SEMESTER_1', 'SEMESTER_2')),
  score DECIMAL(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  grade_letter NVARCHAR(4) NOT NULL,
  remarks NVARCHAR(400) NULL,
  recorded_by INT NULL REFERENCES users(id),
  updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_grade_entry UNIQUE (student_id, subject_id, academic_year_id, semester)
);

CREATE TABLE event_categories (
  id INT IDENTITY(1,1) PRIMARY KEY,
  slug NVARCHAR(64) NOT NULL UNIQUE,
  name NVARCHAR(120) NOT NULL,
  name_km NVARCHAR(120) NOT NULL,
  color NVARCHAR(16) NOT NULL,
  is_system BIT NOT NULL DEFAULT 1
);

CREATE TABLE events (
  id INT IDENTITY(1,1) PRIMARY KEY,
  title NVARCHAR(200) NOT NULL,
  title_km NVARCHAR(200) NULL,
  description NVARCHAR(MAX) NULL,
  description_km NVARCHAR(MAX) NULL,
  category_id INT NOT NULL REFERENCES event_categories(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time NVARCHAR(8) NOT NULL,
  end_time NVARCHAR(8) NOT NULL,
  location NVARCHAR(255) NOT NULL,
  latitude FLOAT NULL,
  longitude FLOAT NULL,
  responsible_teacher_id INT NULL REFERENCES teachers(id),
  assigned_class_id INT NULL REFERENCES classes(id),
  status NVARCHAR(16) NOT NULL DEFAULT 'SCHEDULED',
  created_by INT NULL REFERENCES users(id),
  created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
