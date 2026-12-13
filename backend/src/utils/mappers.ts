export interface BookRow {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  published_year: number;
  total_copies: number;
  available_copies: number;
  floor: number;
  wing: string;
  rack: string;
  shelf_number: string;
  call_number: string;
  cover_gradient: string;
  description: string;
  publisher: string;
  tags: string[] | string;
}

export function mapBook(row: BookRow) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    category: row.category,
    publishedYear: row.published_year,
    totalCopies: row.total_copies,
    availableCopies: row.available_copies,
    shelfLocation: {
      floor: row.floor,
      wing: row.wing,
      rack: row.rack,
      shelfNumber: row.shelf_number,
      callNumber: row.call_number,
    },
    coverGradient: row.cover_gradient,
    description: row.description,
    publisher: row.publisher,
    tags: Array.isArray(row.tags) ? row.tags : JSON.parse(row.tags || '[]'),
  };
}

export interface UserRow {
  id: string;
  role: 'STUDENT' | 'LIBRARIAN' | 'ADMIN';
  name: string;
  email: string;
  password_hash?: string;
  usn?: string;
  library_id?: string;
  department?: string;
  semester?: number;
  max_borrow_limit?: number;
  avatar_color?: string;
  staff_id?: string;
  desk?: string;
  shift?: string;
  admin_id?: string;
  role_title?: string;
}

export function mapUser(row: UserRow) {
  if (row.role === 'STUDENT') {
    return {
      id: row.id,
      name: row.name,
      usn: row.usn || '',
      libraryId: row.library_id || '',
      email: row.email,
      department: row.department || '',
      semester: row.semester || 1,
      maxBorrowLimit: row.max_borrow_limit ?? 4,
      avatarColor: row.avatar_color || 'from-blue-600 to-indigo-600',
    };
  }
  if (row.role === 'LIBRARIAN') {
    return {
      id: row.id,
      name: row.name,
      staffId: row.staff_id || '',
      email: row.email,
      desk: row.desk || '',
      shift: row.shift || '',
    };
  }
  return {
    id: row.id,
    name: row.name,
    adminId: row.admin_id || '',
    email: row.email,
    roleTitle: row.role_title || 'Library Administrator',
  };
}

export function formatDateStr(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  return String(val).slice(0, 10);
}
