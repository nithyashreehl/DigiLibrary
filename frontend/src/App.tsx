import React, { useState, useEffect, useCallback } from 'react';
import {
  Book,
  Loan,
  Reservation,
  StudentUser,
  LibrarianUser,
  AdminUser,
  ShelfLocation,
  AuthSession,
  LibraryFloorLocation,
  LibraryNotification,
  Ebook,
} from './types/library';
import { apiService } from './services/apiService';
import { AuthScreen } from './components/AuthScreen';
import { Navbar, StudentTab, LibrarianTab, AdminTab } from './components/Navbar';
import { StudentCatalog } from './components/StudentCatalog';
import { MyLoansView } from './components/MyLoansView';
import { ReservationsView } from './components/ReservationsView';
import { LibrarianPortal } from './components/LibrarianPortal';
import { AdminPortal } from './components/AdminPortal';
import { EbookLibraryView } from './components/EbookLibraryView';
import { BookModal } from './components/BookModal';
import { Toast, ToastMessage } from './components/Toast';

export const App: React.FC = () => {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => apiService.getSession());
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Active Tabs for each role
  const [studentTab, setStudentTab] = useState<StudentTab>('CATALOG');
  const [librarianTab, setLibrarianTab] = useState<LibrarianTab>('CIRCULATION');
  const [adminTab, setAdminTab] = useState<AdminTab>('ANALYTICS');

  // Core Data from PostgreSQL via Express API
  const [books, setBooks] = useState<Book[]>([]);
  const [recommendations, setRecommendations] = useState<Book[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [librarians, setLibrarians] = useState<LibrarianUser[]>([]);
  const [locations, setLocations] = useState<LibraryFloorLocation[]>([]);
  const [notifications, setNotifications] = useState<LibraryNotification[]>([]);
  const [ebooks, setEbooks] = useState<Ebook[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({
      id: String(Date.now()),
      type,
      message,
    });
  }, []);

  const syncState = useCallback(async () => {
    const session = apiService.getSession();
    if (!session) return;

    setIsLoadingData(true);
    try {
      const [booksData, loansData, resData, ebooksData, locData, notifData] = await Promise.all([
        apiService.getBooks(),
        apiService.getLoans(),
        apiService.getReservations(),
        apiService.getEbooks(),
        apiService.getLocations(),
        apiService.getNotifications(),
      ]);

      setBooks(booksData);
      setLoans(loansData);
      setReservations(resData);
      setEbooks(ebooksData);
      setLocations(locData);
      setNotifications(notifData);

      if (session.role === 'STUDENT') {
        const recs = await apiService.getRecommendations();
        setRecommendations(recs);
      }

      if (session.role === 'LIBRARIAN' || session.role === 'ADMIN') {
        const studData = await apiService.getStudents();
        setStudents(studData);
      }

      if (session.role === 'ADMIN') {
        const libData = await apiService.getLibrarians();
        setLibrarians(libData);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load library data';
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('authentication required')) {
        apiService.clearAuth();
        setAuthSession(null);
      }
      showToast('error', msg);
    } finally {
      setIsLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (authSession) {
      syncState();
    }
  }, [authSession, syncState]);

  useEffect(() => {
    if (!authSession) return;
    const timer = setInterval(() => {
      apiService.getNotifications().then(setNotifications).catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [authSession]);

  // Auth Handlers
  const handleLoginSuccess = (session: AuthSession) => {
    setAuthSession(session);
    setStudentTab('CATALOG');
    setLibrarianTab('CIRCULATION');
    setAdminTab('ANALYTICS');
    showToast(
      'success',
      `Welcome to DigiLibrary, ${session.user.name} (${session.role === 'STUDENT' ? 'Student' : session.role === 'LIBRARIAN' ? 'Librarian' : 'Administrator'})`
    );
  };

  const handleLogout = () => {
    apiService.clearAuth();
    setAuthSession(null);
    setSelectedBook(null);
    setBooks([]);
    setLoans([]);
    setReservations([]);
    showToast('info', 'Logged out successfully. Returned to DigiLibrary sign-in.');
  };

  const handleRefreshData = () => {
    syncState();
    showToast('info', 'Synchronized latest records from DigiLibrary server.');
  };

  // Student Actions
  const currentStudent = authSession?.role === 'STUDENT' ? (authSession.user as StudentUser) : null;

  const handleBorrowBook = async (book: Book) => {
    if (!currentStudent) return;
    try {
      const res = await apiService.issueBook(book.id);
      showToast('success', res.message);
      await syncState();
      if (selectedBook && selectedBook.id === book.id) {
        setSelectedBook(null);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not borrow book');
    }
  };

  const handleReserveBook = async (book: Book) => {
    if (!currentStudent) return;
    try {
      const res = await apiService.reserveBook(book.id);
      showToast('success', res.message);
      await syncState();
      if (selectedBook && selectedBook.id === book.id) {
        setSelectedBook(null);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not reserve book');
    }
  };

  const handleReturnBook = async (loanId: string) => {
    try {
      const res = await apiService.returnBook(loanId);
      showToast('success', res.message);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not return book');
    }
  };

  const handlePayFine = async (loanId: string) => {
    try {
      const res = await apiService.payFine(loanId);
      showToast('success', res.message);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not process fine payment');
    }
  };

  const handleCancelReservation = async (resId: string) => {
    try {
      const res = await apiService.cancelReservation(resId);
      showToast('info', res.message);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not cancel reservation');
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await apiService.markNotificationRead(notifId);
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    } catch {
      // ignore
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await apiService.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = (notif: LibraryNotification) => {
    if (!notif.actionTab || !authSession) return;
    if (authSession.role === 'STUDENT') {
      if (['CATALOG', 'EBOOKS', 'MY_LOANS', 'RESERVATIONS'].includes(notif.actionTab)) {
        setStudentTab(notif.actionTab as StudentTab);
      }
    } else if (authSession.role === 'LIBRARIAN') {
      if (['CIRCULATION', 'STUDENT_LOOKUP', 'RESERVATIONS', 'FINES', 'CATALOG', 'EBOOKS'].includes(notif.actionTab)) {
        setLibrarianTab(notif.actionTab as LibrarianTab);
      }
    } else if (authSession.role === 'ADMIN') {
      if (['ANALYTICS', 'CATALOG', 'EBOOKS', 'STUDENTS', 'LIBRARIANS', 'LOCATIONS'].includes(notif.actionTab)) {
        setAdminTab(notif.actionTab as AdminTab);
      }
    }
  };

  // Librarian & Admin Actions
  const handleLibrarianIssue = async (bookId: string, studentId: string) => {
    try {
      const res = await apiService.issueBook(bookId, studentId);
      showToast('success', `Issued: ${res.message}`);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Issue failed');
    }
  };

  const handleWaiveFine = async (loanId: string) => {
    try {
      const res = await apiService.waiveFine(loanId);
      showToast('info', res.message);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Waive fine failed');
    }
  };

  const handleAddNewBook = async (newBook: Omit<Book, 'id'>) => {
    try {
      const created = await apiService.addBook(newBook);
      showToast('success', `Added "${created.title}" to catalog.`);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Add book failed');
    }
  };

  const handleUpdateShelf = async (bookId: string, shelfLocation: ShelfLocation) => {
    try {
      const updated = await apiService.updateShelfLocation(bookId, shelfLocation);
      showToast('success', `Updated shelf coordinates for "${updated.title}".`);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Update shelf failed');
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    try {
      await apiService.deleteBook(bookId);
      showToast('info', 'Book removed from catalog.');
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete book failed');
    }
  };

  const handleAddStudent = async (studentData: Omit<StudentUser, 'id'>) => {
    try {
      const created = await apiService.addStudent(studentData);
      showToast('success', `Registered ${created.name} (${created.usn}).`);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Add student failed');
    }
  };

  const handleAddLibrarian = async (libData: Omit<LibrarianUser, 'id'>) => {
    try {
      const created = await apiService.addLibrarian(libData);
      showToast('success', `Added staff member ${created.name}.`);
      await syncState();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Add librarian failed');
    }
  };

  if (!authSession) {
    return (
      <>
        <AuthScreen onLoginSuccess={handleLoginSuccess} />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const studentLoans = currentStudent ? loans.filter((l) => l.studentId === currentStudent.id) : [];
  const activeStudentLoans = studentLoans.filter((l) => l.status === 'ACTIVE' || l.status === 'DUE_SOON' || l.status === 'OVERDUE');
  const hasOverdue = activeStudentLoans.some((l) => l.status === 'OVERDUE');
  const studentReservations = currentStudent
    ? reservations.filter((r) => r.studentId === currentStudent.id)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-blue-100 selection:text-blue-900">
      <Navbar
        currentRole={authSession.role}
        currentUser={authSession.user}
        studentTab={studentTab}
        onStudentTabChange={setStudentTab}
        librarianTab={librarianTab}
        onLibrarianTabChange={setLibrarianTab}
        adminTab={adminTab}
        onAdminTabChange={setAdminTab}
        activeLoansCount={activeStudentLoans.length}
        hasOverdue={hasOverdue}
        reservationsCount={studentReservations.length}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onNotificationClick={handleNotificationClick}
        onLogout={handleLogout}
        onResetData={handleRefreshData}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isLoadingData && books.length === 0 && (
          <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
            Loading library records from server...
          </div>
        )}

        {/* 1. STUDENT VIEW */}
        {authSession.role === 'STUDENT' && currentStudent && (
          <div>
            {studentTab === 'CATALOG' && (
              <StudentCatalog
                books={books}
                loans={loans}
                reservations={reservations}
                student={currentStudent}
                recommendations={recommendations}
                onSelectBook={(book) => setSelectedBook(book)}
                onBorrowBook={handleBorrowBook}
                onReserveBook={handleReserveBook}
              />
            )}

            {studentTab === 'EBOOKS' && (
              <EbookLibraryView
                ebooks={ebooks}
                userRole="STUDENT"
                onRefresh={syncState}
                onToast={showToast}
              />
            )}

            {studentTab === 'MY_LOANS' && (
              <MyLoansView
                loans={studentLoans}
                student={currentStudent}
                onReturnBook={handleReturnBook}
                onPayFine={handlePayFine}
              />
            )}

            {studentTab === 'RESERVATIONS' && (
              <ReservationsView
                reservations={studentReservations}
                student={currentStudent}
                onCancelReservation={handleCancelReservation}
              />
            )}
          </div>
        )}

        {/* 2. LIBRARIAN VIEW */}
        {authSession.role === 'LIBRARIAN' && (
          librarianTab === 'EBOOKS' ? (
            <EbookLibraryView
              ebooks={ebooks}
              userRole="LIBRARIAN"
              onRefresh={syncState}
              onToast={showToast}
            />
          ) : (
            <LibrarianPortal
              librarian={authSession.user as LibrarianUser}
              activeTab={librarianTab}
              books={books}
              loans={loans}
              reservations={reservations}
              students={students}
              onIssueBook={handleLibrarianIssue}
              onReturnBook={handleReturnBook}
              onCollectFine={handlePayFine}
              onWaiveFine={handleWaiveFine}
              onCancelReservation={handleCancelReservation}
            />
          )
        )}

        {/* 3. ADMIN VIEW */}
        {authSession.role === 'ADMIN' && (
          adminTab === 'EBOOKS' ? (
            <EbookLibraryView
              ebooks={ebooks}
              userRole="ADMIN"
              onRefresh={syncState}
              onToast={showToast}
            />
          ) : (
            <AdminPortal
              admin={authSession.user as AdminUser}
              activeTab={adminTab}
              books={books}
              loans={loans}
              reservations={reservations}
              students={students}
              librarians={librarians}
              locations={locations}
              onAddNewBook={handleAddNewBook}
              onUpdateShelf={handleUpdateShelf}
              onDeleteBook={handleDeleteBook}
              onAddStudent={handleAddStudent}
              onAddLibrarian={handleAddLibrarian}
            />
          )
        )}
      </main>

      <BookModal
        book={selectedBook}
        onClose={() => setSelectedBook(null)}
        onBorrow={handleBorrowBook}
        onReserve={handleReserveBook}
        hasActiveLoan={Boolean(
          selectedBook && currentStudent && activeStudentLoans.some((l) => l.bookId === selectedBook.id)
        )}
        hasReservation={Boolean(
          selectedBook &&
            currentStudent &&
            studentReservations.some(
              (r) =>
                r.bookId === selectedBook.id &&
                (r.status === 'WAITING' || r.status === 'READY_FOR_PICKUP')
            )
        )}
        canBorrowMore={Boolean(
          currentStudent && activeStudentLoans.length < currentStudent.maxBorrowLimit
        )}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />

      <footer className="bg-white border-t border-slate-200 mt-12 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <span className="font-bold text-slate-800">DigiLibrary</span>
            <span>•</span>
            <span>Digital College Library Management System</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Full-Stack REST API & PostgreSQL</span>
            <span>•</span>
            <span>JWT Role-Based Access Control</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
