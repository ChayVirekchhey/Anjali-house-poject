export type Language = 'en' | 'km';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'ADMIN' | 'STAFF' | 'STUDENT';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  full_name_km: string;
  role: UserRole;
  phone: string;
  avatar_url: string;
  is_active?: number;
  has_password?: number;
  linked_students_count?: number;
}

export interface ClassItem {
  id: number;
  class_code: string;
  name: string;
  name_km: string;
  program: string;
  grade_level: string;
  teacher_id: number | null;
  teacher_name?: string;
  teacher_name_km?: string;
  academic_year?: string;
  capacity: number;
  enrolled_count?: number;
  room: string;
  schedule: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface StudentItem {
  id: number;
  student_code: string;
  full_name: string;
  full_name_km: string;
  date_of_birth: string;
  gender: 'Male' | 'Female' | 'Other';
  photo_url: string;
  class_id: number | null;
  class_name?: string;
  class_name_km?: string;
  program?: string;
  guardian_name: string;
  guardian_phone: string;
  address: string;
  enrollment_date: string;
  registration_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'TRANSFERRED';
  notes: string;
}

export interface TeacherItem {
  id: number;
  teacher_code: string;
  full_name: string;
  full_name_km: string;
  gender: 'Male' | 'Female' | 'Other';
  subject_specialty: string;
  phone: string;
  email: string;
  status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
  joined_date: string;
  class_count?: number;
}

export interface ClassTransferItem {
  id: number;
  student_id: number;
  student_code: string;
  student_name: string;
  student_name_km: string;
  from_class_id: number | null;
  from_class_name: string | null;
  to_class_id: number;
  to_class_name: string;
  effective_date: string;
  reason: string;
  transferred_by_name: string;
  created_at: string;
}

export interface AttendanceItem {
  id: number;
  student_id: number;
  student_code: string;
  student_name: string;
  student_name_km: string;
  class_id: number;
  class_name: string;
  attendance_date: string;
  session: 'MORNING' | 'AFTERNOON' | 'FULL_DAY';
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  note: string;
}

export interface SubjectItem {
  id: number;
  code: string;
  name: string;
  name_km: string;
  max_score: number;
  program: string;
}

export interface GradeItem {
  id: number;
  student_id: number;
  student_code: string;
  student_name: string;
  student_name_km: string;
  class_id: number;
  class_name: string;
  subject_id: number;
  subject_name: string;
  subject_name_km: string;
  academic_year: string;
  semester: 'SEMESTER_1' | 'SEMESTER_2';
  score: number;
  grade_letter: string;
  remarks: string;
}

export interface EventCategoryItem {
  id: number;
  slug: string;
  name: string;
  name_km: string;
  color: string;
}

export interface EventItem {
  id: number;
  title: string;
  title_km: string;
  description: string;
  description_km: string;
  category_id: number;
  category_name: string;
  category_name_km: string;
  category_color: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  location: string;
  latitude: number;
  longitude: number;
  cover_image_url: string;
  responsible_teacher_id: number | null;
  teacher_name?: string;
  assigned_class_id: number | null;
  class_name?: string;
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
}

export interface NewsItem {
  id: number;
  title: string;
  title_km: string;
  summary: string;
  summary_km: string;
  content: string;
  content_km: string;
  category: string;
  image_url: string;
  published_at: string;
}

export interface GalleryItem {
  id: number;
  title: string;
  title_km: string;
  category: string;
  image_url: string;
  caption: string;
  caption_km: string;
  created_at: string;
}

export interface QuestionItem {
  id: number;
  user_id: number | null;
  author_name: string;
  subject: string;
  question_text: string;
  is_private: number;
  status: 'OPEN' | 'ANSWERED' | 'CLOSED';
  admin_reply: string;
  replied_at: string | null;
  created_at: string;
}

export interface ContactMessageItem {
  id: number;
  sender_name: string;
  sender_email: string;
  sender_phone: string;
  subject: string;
  message: string;
  status: 'NEW' | 'READ' | 'RESOLVED';
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  title_km: string;
  body: string;
  body_km: string;
  is_read: number;
  created_at: string;
}

export type DashboardTab =
  | 'dashboard'
  | 'students'
  | 'registration'
  | 'attendance'
  | 'grades'
  | 'classes'
  | 'transfers'
  | 'teachers'
  | 'news'
  | 'events'
  | 'calendar'
  | 'gallery'
  | 'qa'
  | 'location'
  | 'contact'
  | 'about'
  | 'users'
  | 'reports'
  | 'notifications'
  | 'settings';
