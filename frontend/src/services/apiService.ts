/// <reference types="vite/client" />
import {
  Book,
  Loan,
  Reservation,
  StudentUser,
  LibrarianUser,
  ShelfLocation,
  AuthSession,
  LibraryNotification,
  LibraryFloorLocation,
  Ebook,
  UserRole,
} from '../types/library';

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'digilibrary_jwt_token_v1';
const SESSION_KEY = 'digilibrary_auth_session_v2';

class ApiService {
  public getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  public getSession(): AuthSession | null {
    try {
      const token = this.getToken();
      const raw = localStorage.getItem(SESSION_KEY);
      if (!token || !raw) return null;
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  }

  public saveAuth(token: string, session: AuthSession): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  public clearAuth(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data as T;
  }

  // --- AUTH ---
  public async login(role: UserRole, identifier: string, password: string): Promise<AuthSession> {
    const data = await this.request<{ token: string; session: AuthSession }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role, identifier, password }),
    });
    this.saveAuth(data.token, data.session);
    return data.session;
  }

  public async registerStudent(payload: {
    name: string;
    usn: string;
    email: string;
    department: string;
    semester: number;
    password?: string;
  }): Promise<AuthSession> {
    const data = await this.request<{ token: string; session: AuthSession }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.saveAuth(data.token, data.session);
    return data.session;
  }

  public async getMe(): Promise<AuthSession> {
    return this.request<AuthSession>('/auth/me');
  }

  // --- BOOKS ---
  public async getBooks(): Promise<Book[]> {
    return this.request<Book[]>('/books');
  }

  public async getRecommendations(): Promise<Book[]> {
    return this.request<Book[]>('/books/recommendations/me');
  }

  public async addBook(book: Omit<Book, 'id'>): Promise<Book> {
    return this.request<Book>('/books', {
      method: 'POST',
      body: JSON.stringify(book),
    });
  }

  public async updateShelfLocation(bookId: string, shelfLocation: ShelfLocation): Promise<Book> {
    return this.request<Book>(`/books/${bookId}/shelf`, {
      method: 'PATCH',
      body: JSON.stringify(shelfLocation),
    });
  }

  public async deleteBook(bookId: string): Promise<void> {
    await this.request(`/books/${bookId}`, { method: 'DELETE' });
  }

  // --- LOANS ---
  public async getLoans(): Promise<Loan[]> {
    return this.request<Loan[]>('/loans');
  }

  public async issueBook(bookId: string, studentId?: string): Promise<{ success: boolean; message: string; loan?: Loan }> {
    return this.request('/loans/issue', {
      method: 'POST',
      body: JSON.stringify({ bookId, studentId }),
    });
  }

  public async returnBook(loanId: string): Promise<{ success: boolean; message: string; fineAmount: number }> {
    return this.request(`/loans/${loanId}/return`, { method: 'POST' });
  }

  public async payFine(loanId: string, amount?: number): Promise<{ success: boolean; message: string }> {
    return this.request(`/loans/${loanId}/pay-fine`, {
      method: 'POST',
      body: JSON.stringify(amount ? { amount } : {}),
    });
  }

  public async waiveFine(loanId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/loans/${loanId}/waive-fine`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // --- RESERVATIONS ---
  public async getReservations(): Promise<Reservation[]> {
    return this.request<Reservation[]>('/reservations');
  }

  public async reserveBook(bookId: string): Promise<{ success: boolean; message: string }> {
    return this.request('/reservations', {
      method: 'POST',
      body: JSON.stringify({ bookId }),
    });
  }

  public async cancelReservation(resId: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/reservations/${resId}`, { method: 'DELETE' });
  }

  // --- USERS & LOCATIONS ---
  public async getStudents(): Promise<StudentUser[]> {
    return this.request<StudentUser[]>('/users/students');
  }

  public async addStudent(data: Omit<StudentUser, 'id' | 'libraryId' | 'avatarColor'> & { password?: string }): Promise<StudentUser> {
    return this.request<StudentUser>('/users/students', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async getLibrarians(): Promise<LibrarianUser[]> {
    return this.request<LibrarianUser[]>('/users/librarians');
  }

  public async addLibrarian(data: Omit<LibrarianUser, 'id'> & { password?: string }): Promise<LibrarianUser> {
    return this.request<LibrarianUser>('/users/librarians', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async getLocations(): Promise<LibraryFloorLocation[]> {
    return this.request<LibraryFloorLocation[]>('/users/locations');
  }

  // --- NOTIFICATIONS ---
  public async getNotifications(): Promise<LibraryNotification[]> {
    return this.request<LibraryNotification[]>('/notifications');
  }

  public async markNotificationRead(id: string): Promise<void> {
    await this.request(`/notifications/${id}/read`, { method: 'PATCH' });
  }

  public async markAllNotificationsRead(): Promise<void> {
    await this.request('/notifications/read-all', { method: 'PATCH' });
  }

  // --- E-BOOKS ---
  public async getEbooks(): Promise<Ebook[]> {
    return this.request<Ebook[]>('/ebooks');
  }

  public async uploadEbook(formData: FormData): Promise<Ebook> {
    return this.request<Ebook>('/ebooks', {
      method: 'POST',
      body: formData,
    });
  }

  public async deleteEbook(id: string): Promise<void> {
    await this.request(`/ebooks/${id}`, { method: 'DELETE' });
  }

  public getEbookStreamUrl(ebook: Ebook, download = false): string {
    if (!ebook.isLocalFile) {
      return ebook.fileUrl;
    }
    const token = this.getToken() || '';
    const dl = download ? '&download=true' : '';
    return `${API_BASE}/ebooks/${ebook.id}/file?token=${encodeURIComponent(token)}${dl}`;
  }
}

export const apiService = new ApiService();
