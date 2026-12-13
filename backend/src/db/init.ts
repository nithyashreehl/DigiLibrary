import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { query } from '../config/db';

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export async function initDatabase(): Promise<void> {
  // Resolve schema.sql from repo root database/schema.sql
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');

  // Strip SQL line comments before splitting statements
  const cleanedSql = schemaSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  const statements = cleanedSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    await query(stmt);
  }

  // Only seed if users table is empty — never overwrite existing user data
  const { rows: existingUsers } = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
  if (Number(existingUsers[0]?.count || 0) > 0) {
    return;
  }

  const studentHash = await bcrypt.hash('demo@student2026', 10);
  const librarianHash = await bcrypt.hash('demo@lib2026', 10);
  const adminHash = await bcrypt.hash('demo@admin2026', 10);

  // 1. Seed Students
  const students = [
    {
      id: 'std_001',
      name: 'Aarav Sharma',
      usn: '1BM22CS045',
      library_id: 'LIB-CS-2022-045',
      email: 'aarav.cs22@bmsce.ac.in',
      department: 'Computer Science & Engineering',
      semester: 6,
      max_borrow_limit: 4,
      avatar_color: 'from-blue-600 to-indigo-600',
    },
    {
      id: 'std_002',
      name: 'Priya Patel',
      usn: '1BM23IS012',
      library_id: 'LIB-IS-2023-012',
      email: 'priya.is23@bmsce.ac.in',
      department: 'Information Science & Engineering',
      semester: 4,
      max_borrow_limit: 4,
      avatar_color: 'from-purple-600 to-pink-600',
    },
    {
      id: 'std_003',
      name: 'Rohan Kumar',
      usn: '1BM24EC088',
      library_id: 'LIB-EC-2024-088',
      email: 'rohan.ec24@bmsce.ac.in',
      department: 'Electronics & Communication',
      semester: 2,
      max_borrow_limit: 4,
      avatar_color: 'from-emerald-600 to-teal-600',
    },
  ];

  for (const s of students) {
    await query(
      `INSERT INTO users (id, role, name, email, password_hash, usn, library_id, department, semester, max_borrow_limit, avatar_color)
       VALUES ($1, 'STUDENT', $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.email, studentHash, s.usn, s.library_id, s.department, s.semester, s.max_borrow_limit, s.avatar_color]
    );
  }

  // 2. Seed Librarians
  const librarians = [
    {
      id: 'lib_001',
      name: 'Meera Krishnan',
      staff_id: 'LIB-STF-01',
      email: 'meera.library@bmsce.ac.in',
      desk: 'Main Circulation Desk (Floor 1)',
      shift: 'Morning Shift (8:30 AM - 3:30 PM)',
    },
    {
      id: 'lib_002',
      name: 'Rajesh Varma',
      staff_id: 'LIB-STF-02',
      email: 'rajesh.library@bmsce.ac.in',
      desk: 'Reference & Journals (Floor 2)',
      shift: 'General Shift (10:00 AM - 5:00 PM)',
    },
    {
      id: 'lib_003',
      name: 'Ananya Sen',
      staff_id: 'LIB-STF-03',
      email: 'ananya.library@bmsce.ac.in',
      desk: 'Digital Section & Cataloging (Floor 3)',
      shift: 'Evening Shift (1:00 PM - 8:00 PM)',
    },
  ];

  for (const l of librarians) {
    await query(
      `INSERT INTO users (id, role, name, email, password_hash, staff_id, desk, shift)
       VALUES ($1, 'LIBRARIAN', $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [l.id, l.name, l.email, librarianHash, l.staff_id, l.desk, l.shift]
    );
  }

  // 3. Seed Admin
  await query(
    `INSERT INTO users (id, role, name, email, password_hash, admin_id, role_title)
     VALUES ($1, 'ADMIN', $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    ['adm_001', 'Dr. K. R. Suresh', 'dean.admin@bmsce.ac.in', adminHash, 'ADM-BMS-01', 'Dean & Chief Library Warden']
  );

  // 4. Seed Floor Locations
  const locations = [
    { id: 'loc_01', floor: 1, wing: 'North Wing (Computer Science)', rack_prefix: 'Rack CS', total_racks: 14, capacity_books: 3500, category_focus: 'Algorithms, Operating Systems, Databases' },
    { id: 'loc_02', floor: 2, wing: 'East Wing (AI & Data Science)', rack_prefix: 'Rack AI', total_racks: 10, capacity_books: 2200, category_focus: 'Artificial Intelligence, Machine Learning, Networks' },
    { id: 'loc_03', floor: 2, wing: 'West Wing (Electronics & Physics)', rack_prefix: 'Rack EC', total_racks: 12, capacity_books: 2800, category_focus: 'VLSI, Digital Logic, Microcontrollers' },
    { id: 'loc_04', floor: 3, wing: 'South Wing (General Engineering)', rack_prefix: 'Rack GE', total_racks: 16, capacity_books: 4000, category_focus: 'Engineering Mathematics, Mechanical, Reference' },
  ];

  for (const loc of locations) {
    await query(
      `INSERT INTO library_locations (id, floor, wing, rack_prefix, total_racks, capacity_books, category_focus)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [loc.id, loc.floor, loc.wing, loc.rack_prefix, loc.total_racks, loc.capacity_books, loc.category_focus]
    );
  }

  // 5. Seed Books
  const books = [
    {
      id: 'book_001',
      title: 'Introduction to Algorithms (4th Edition)',
      author: 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein',
      isbn: '978-0262046305',
      category: 'Algorithms & Data Structures',
      published_year: 2022,
      total_copies: 8,
      available_copies: 3,
      floor: 1,
      wing: 'North Wing (Computer Science)',
      rack: 'Rack CS-02',
      shelf_number: 'Tier B (Eye Level)',
      call_number: 'QA76.6 .C66 2022',
      cover_gradient: 'from-blue-600 to-indigo-800',
      description: 'A comprehensive textbook and standard reference on modern algorithms covering divide-and-conquer, graph algorithms, dynamic programming, and complexity theory.',
      publisher: 'MIT Press',
      tags: ['Core CSE', 'Data Structures', 'Competitive Programming', 'Sem 3-4'],
    },
    {
      id: 'book_002',
      title: 'Database System Concepts (7th Edition)',
      author: 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan',
      isbn: '978-0078022159',
      category: 'Database Systems',
      published_year: 2020,
      total_copies: 6,
      available_copies: 1,
      floor: 1,
      wing: 'North Wing (Computer Science)',
      rack: 'Rack CS-04',
      shelf_number: 'Tier C',
      call_number: 'QA76.9.D3 S56 2020',
      cover_gradient: 'from-emerald-600 to-teal-800',
      description: 'Covers relational databases, SQL, entity-relationship modeling, normalization, transaction management, and distributed database architectures.',
      publisher: 'McGraw-Hill Education',
      tags: ['DBMS', 'SQL', 'Core CSE', 'Sem 5'],
    },
    {
      id: 'book_003',
      title: 'Operating System Concepts (10th Edition)',
      author: 'Abraham Silberschatz, Peter Baer Galvin, Greg Gagne',
      isbn: '978-1119456339',
      category: 'Operating Systems',
      published_year: 2018,
      total_copies: 5,
      available_copies: 0,
      floor: 1,
      wing: 'North Wing (Computer Science)',
      rack: 'Rack CS-05',
      shelf_number: 'Tier A (Top)',
      call_number: 'QA76.76.O63 S55 2018',
      cover_gradient: 'from-amber-600 to-orange-800',
      description: 'Essential guide to process scheduling, concurrency, deadlocks, memory management, virtual memory, and file system internals.',
      publisher: 'Wiley',
      tags: ['OS', 'Systems', 'Kernel', 'Sem 4'],
    },
    {
      id: 'book_004',
      title: 'Computer Networking: A Top-Down Approach (8th Ed)',
      author: 'James F. Kurose, Keith W. Ross',
      isbn: '978-0136681557',
      category: 'Computer Networks',
      published_year: 2021,
      total_copies: 7,
      available_copies: 4,
      floor: 2,
      wing: 'East Wing (AI & Data Science)',
      rack: 'Rack AI-01',
      shelf_number: 'Tier B (Eye Level)',
      call_number: 'TK5105.5 .K87 2021',
      cover_gradient: 'from-cyan-600 to-sky-800',
      description: 'Modern approach to computer networking starting at the application layer down to physical protocols, TCP/IP, routing, and wireless security.',
      publisher: 'Pearson',
      tags: ['Networks', 'TCP/IP', 'Core ISE', 'Sem 5'],
    },
    {
      id: 'book_005',
      title: 'Artificial Intelligence: A Modern Approach (4th Ed)',
      author: 'Stuart Russell, Peter Norvig',
      isbn: '978-0134610993',
      category: 'Artificial Intelligence & ML',
      published_year: 2020,
      total_copies: 4,
      available_copies: 0,
      floor: 2,
      wing: 'East Wing (AI & Data Science)',
      rack: 'Rack AI-03',
      shelf_number: 'Tier B (Eye Level)',
      call_number: 'Q335 .R86 2020',
      cover_gradient: 'from-violet-600 to-purple-800',
      description: 'The authoritative textbook on intelligent agents, search algorithms, probabilistic reasoning, machine learning, and neural networks.',
      publisher: 'Pearson',
      tags: ['AI/ML', 'Elective', 'Research', 'Sem 6-7'],
    },
    {
      id: 'book_006',
      title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
      author: 'Robert C. Martin',
      isbn: '978-0132350884',
      category: 'Software Engineering',
      published_year: 2008,
      total_copies: 6,
      available_copies: 5,
      floor: 1,
      wing: 'North Wing (Computer Science)',
      rack: 'Rack CS-09',
      shelf_number: 'Tier D (Lower)',
      call_number: 'QA76.76.D47 M36 2008',
      cover_gradient: 'from-slate-700 to-slate-900',
      description: 'Practical principles, patterns, and practices for writing clean, maintainable, testable software code in modern engineering teams.',
      publisher: 'Prentice Hall',
      tags: ['Software Engineering', 'Best Practices', 'Industry'],
    },
    {
      id: 'book_007',
      title: 'Digital Design (6th Edition)',
      author: 'M. Morris Mano, Michael D. Ciletti',
      isbn: '978-0134549897',
      category: 'Electronics & Communication',
      published_year: 2018,
      total_copies: 9,
      available_copies: 6,
      floor: 2,
      wing: 'West Wing (Electronics & Physics)',
      rack: 'Rack EC-02',
      shelf_number: 'Tier B (Eye Level)',
      call_number: 'TK7888.3 .M34 2018',
      cover_gradient: 'from-rose-600 to-red-800',
      description: 'Foundational text on Boolean algebra, combinational and sequential logic circuits, Verilog HDL, and digital system design.',
      publisher: 'Pearson',
      tags: ['Digital Logic', 'ECE Core', 'VLSI', 'Sem 3'],
    },
    {
      id: 'book_008',
      title: 'Higher Engineering Mathematics (44th Edition)',
      author: 'B. S. Grewal',
      isbn: '978-8193328491',
      category: 'Engineering Mathematics',
      published_year: 2019,
      total_copies: 12,
      available_copies: 8,
      floor: 3,
      wing: 'South Wing (General Engineering)',
      rack: 'Rack GE-01',
      shelf_number: 'Tier A (Top)',
      call_number: 'TA330 .G74 2019',
      cover_gradient: 'from-indigo-600 to-blue-900',
      description: 'Comprehensive engineering mathematics covering linear algebra, differential equations, Fourier transforms, probability, and numerical methods.',
      publisher: 'Khanna Publishers',
      tags: ['Maths', 'All Branches', 'Sem 1-4'],
    },
  ];

  for (const b of books) {
    await query(
      `INSERT INTO books (id, title, author, isbn, category, published_year, total_copies, available_copies, floor, wing, rack, shelf_number, call_number, cover_gradient, description, publisher, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        b.id, b.title, b.author, b.isbn, b.category, b.published_year,
        b.total_copies, b.available_copies, b.floor, b.wing, b.rack,
        b.shelf_number, b.call_number, b.cover_gradient, b.description,
        b.publisher, JSON.stringify(b.tags),
      ]
    );
  }

  // 6. Seed Loans (including 1 active due tomorrow for reminder testing, 1 overdue with fine, 1 returned)
  const loans = [
    {
      id: 'loan_001',
      book_id: 'book_001',
      student_id: 'std_001',
      issue_date: addDays(-13),
      due_date: addDays(1), // Due tomorrow -> eligible for 1-day return reminder!
      return_date: null,
      status: 'DUE_SOON',
      fine_amount: 0,
      fine_paid: false,
      fine_due_date: null,
    },
    {
      id: 'loan_002',
      book_id: 'book_002',
      student_id: 'std_001',
      issue_date: addDays(-18),
      due_date: addDays(-4), // 4 days overdue -> ₹20 fine
      return_date: null,
      status: 'OVERDUE',
      fine_amount: 20,
      fine_paid: false,
      fine_due_date: addDays(1), // Fine payment due tomorrow!
    },
    {
      id: 'loan_003',
      book_id: 'book_004',
      student_id: 'std_002',
      issue_date: addDays(-20),
      due_date: addDays(-6),
      return_date: addDays(-7),
      status: 'RETURNED',
      fine_amount: 0,
      fine_paid: true,
      fine_due_date: null,
    },
  ];

  for (const l of loans) {
    await query(
      `INSERT INTO loans (id, book_id, student_id, issue_date, due_date, return_date, status, fine_amount, fine_paid, fine_due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [l.id, l.book_id, l.student_id, l.issue_date, l.due_date, l.return_date, l.status, l.fine_amount, l.fine_paid, l.fine_due_date]
    );
  }

  // 7. Seed Reservations
  await query(
    `INSERT INTO reservations (id, book_id, student_id, reserved_at, status, queue_position)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    ['res_001', 'book_003', 'std_001', addDays(-2), 'WAITING', 1]
  );

  // 8. Seed Notifications
  await query(
    `INSERT INTO notifications (id, user_id, title, message, type, date, read)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO NOTHING`,
    ['notif_001', 'std_001', 'Book Due Tomorrow', 'Please return "Introduction to Algorithms (4th Edition)" by tomorrow to avoid ₹5/day overdue charges.', 'warning', addDays(0), false]
  );

  // 9. Seed Open Educational Resource (OER) / Public-Domain E-Books
  const ebooks = [
    {
      id: 'ebook_001',
      title: 'Open Data Structures (in Java / Pseudocode)',
      author: 'Pat Morin',
      subject: 'Data Structures',
      description: 'An open-source textbook covering arrays, linked lists, skiplists, hash tables, binary trees, heaps, and graphs (CC BY 4.0).',
      cover_gradient: 'from-blue-600 to-indigo-700',
      file_url: 'https://opendatastructures.org/ods-java.pdf',
      license_type: 'CC BY 4.0 (Open Educational Resource)',
      allow_download: true,
      uploaded_by: 'adm_001',
    },
    {
      id: 'ebook_002',
      title: 'Operating Systems: Three Easy Pieces',
      author: 'Remzi H. Arpaci-Dusseau, Andrea C. Arpaci-Dusseau',
      subject: 'Operating Systems',
      description: 'A freely available textbook centered around virtualization, concurrency, and persistence in modern operating systems.',
      cover_gradient: 'from-amber-600 to-orange-700',
      file_url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/preface.pdf',
      license_type: 'Free Educational Edition (Read-Only)',
      allow_download: false,
      uploaded_by: 'adm_001',
    },
    {
      id: 'ebook_003',
      title: 'Think Python: How to Think Like a Computer Scientist',
      author: 'Allen B. Downey',
      subject: 'Programming Languages',
      description: 'An introduction to Python programming for beginners, emphasizing problem solving, data structures, and clean design (CC BY-NC).',
      cover_gradient: 'from-emerald-600 to-teal-700',
      file_url: 'https://greenteapress.com/thinkpython2/thinkpython2.pdf',
      license_type: 'CC BY-NC 3.0 (Open Educational Resource)',
      allow_download: true,
      uploaded_by: 'adm_001',
    },
    {
      id: 'ebook_004',
      title: 'An Introduction to Computer Networks',
      author: 'Peter L. Dordal',
      subject: 'Computer Networks',
      description: 'Open textbook covering Ethernet, IPv4/IPv6, routing protocols, TCP congestion control, and network security.',
      cover_gradient: 'from-cyan-600 to-sky-700',
      file_url: 'https://intronetworks.cs.luc.edu/current2/uhtml/ComputerNetworks.pdf',
      license_type: 'CC BY-NC-ND (Read-Only)',
      allow_download: false,
      uploaded_by: 'adm_001',
    },
  ];

  for (const eb of ebooks) {
    await query(
      `INSERT INTO ebooks (id, title, author, subject, description, cover_gradient, file_url, license_type, allow_download, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [eb.id, eb.title, eb.author, eb.subject, eb.description, eb.cover_gradient, eb.file_url, eb.license_type, eb.allow_download, eb.uploaded_by]
    );
  }
}
