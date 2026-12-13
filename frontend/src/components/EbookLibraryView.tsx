import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Download,
  Eye,
  Lock,
  PlusCircle,
  Trash2,
  X,
  Upload,
  BookOpen,
} from 'lucide-react';
import { Ebook, UserRole } from '../types/library';
import { apiService } from '../services/apiService';

interface EbookLibraryViewProps {
  ebooks: Ebook[];
  userRole: UserRole;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const EBOOK_SUBJECTS = [
  'ALL',
  'Data Structures',
  'DBMS',
  'Computer Networks',
  'Operating Systems',
  'Software Engineering',
  'Programming Languages',
  'Mathematics',
];

export const EbookLibraryView: React.FC<EbookLibraryViewProps> = ({
  ebooks,
  userRole,
  onRefresh,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [readingEbook, setReadingEbook] = useState<Ebook | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Admin upload state
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subject, setSubject] = useState('Data Structures');
  const [description, setDescription] = useState('');
  const [licenseType, setLicenseType] = useState('CC BY 4.0 (Open Educational Resource)');
  const [allowDownload, setAllowDownload] = useState(true);
  const [fileUrl, setFileUrl] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredEbooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ebooks.filter((e) => {
      const matchesSubject = selectedSubject === 'ALL' || e.subject === selectedSubject;
      const matchesQuery =
        !q || e.title.toLowerCase().includes(q) || e.author.toLowerCase().includes(q);
      return matchesSubject && matchesQuery;
    });
  }, [ebooks, searchQuery, selectedSubject]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !author || (!pdfFile && !fileUrl)) {
      onToast('error', 'Please provide title, author, and either a PDF file or an OER PDF URL.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('author', author);
      fd.append('subject', subject);
      fd.append('description', description);
      fd.append('licenseType', licenseType);
      fd.append('allowDownload', String(allowDownload));
      if (pdfFile) {
        fd.append('pdf', pdfFile);
      } else {
        fd.append('fileUrl', fileUrl);
      }

      await apiService.uploadEbook(fd);
      onToast('success', `Added e-book "${title}" to Digital Library.`);
      setShowUploadModal(false);
      setTitle('');
      setAuthor('');
      setDescription('');
      setFileUrl('');
      setPdfFile(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to upload e-book');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (ebook: Ebook) => {
    try {
      await apiService.deleteEbook(ebook.id);
      onToast('info', `Removed "${ebook.title}" from E-Book Library.`);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete e-book');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-indigo-800/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase font-bold tracking-widest text-cyan-300 bg-cyan-500/20 px-2.5 py-0.5 rounded-full border border-cyan-400/30">
            Open Educational Resources & Licensed PDFs
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
            DigiLibrary E-Book Repository
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm mt-1">
            Read digital textbooks online by subject. Downloads are enabled only where licensing permits.
          </p>
        </div>

        {userRole === 'ADMIN' && (
          <button
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-xl shadow-lg transition-all self-start md:self-auto"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Upload E-Book</span>
          </button>
        )}
      </div>

      {/* Search & Subject Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search e-books by title or author..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {EBOOK_SUBJECTS.map((subj) => (
            <button
              key={subj}
              onClick={() => setSelectedSubject(subj)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                selectedSubject === subj
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {subj === 'ALL' ? 'All Subjects' : subj}
            </button>
          ))}
        </div>
      </div>

      {/* E-Book Grid */}
      {filteredEbooks.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700">No e-books match your filter</h3>
          <p className="text-xs text-slate-500 mt-1">Try another subject or clear your search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEbooks.map((ebook) => (
            <div
              key={ebook.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition-all"
            >
              <div>
                <div className={`h-24 bg-gradient-to-r ${ebook.coverGradient} p-4 flex items-end justify-between text-white`}>
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-black/25 px-2.5 py-1 rounded-full">
                    {ebook.subject}
                  </span>
                  <BookOpen className="w-6 h-6 opacity-80" />
                </div>
                <div className="p-5 space-y-2">
                  <h3 className="font-bold text-slate-900 text-base leading-snug">{ebook.title}</h3>
                  <p className="text-xs font-medium text-slate-500">By {ebook.author}</p>
                  <p className="text-xs text-slate-600 line-clamp-3">{ebook.description}</p>
                  <div className="pt-1 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        ebook.allowDownload
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {ebook.allowDownload ? (
                        <>
                          <Download className="w-3 h-3" /> Download Permitted
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Read-Only License
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{ebook.licenseType}</p>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => setReadingEbook(ebook)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2 px-3 rounded-xl transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Read Online</span>
                </button>

                {ebook.allowDownload && (
                  <a
                    href={apiService.getEbookStreamUrl(ebook, true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2 px-3 rounded-xl transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </a>
                )}

                {userRole === 'ADMIN' && (
                  <button
                    onClick={() => handleDelete(ebook)}
                    title="Delete E-Book"
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Online PDF Reader Modal */}
      {readingEbook && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{readingEbook.title}</h3>
                <p className="text-xs text-slate-500">
                  {readingEbook.author} • {readingEbook.licenseType}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {readingEbook.allowDownload && (
                  <a
                    href={apiService.getEbookStreamUrl(readingEbook, true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </a>
                )}
                <button
                  onClick={() => setReadingEbook(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100">
              <iframe
                src={apiService.getEbookStreamUrl(readingEbook, false)}
                title={readingEbook.title}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Admin Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-5 h-5 text-blue-600" />
                <span>Add Digital E-Book</span>
              </h3>
              <button onClick={() => setShowUploadModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  placeholder="e.g., Operating Systems: Three Easy Pieces"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Author *</label>
                  <input
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  >
                    {EBOOK_SUBJECTS.filter((s) => s !== 'ALL').map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Upload PDF File (stored in object storage)</label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Or External OER PDF URL</label>
                <input
                  type="url"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://opendatastructures.org/ods-java.pdf"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">License</label>
                <input
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                />
                <span>Allow PDF download (uncheck for read-only license)</span>
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-700 text-white font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Uploading...' : 'Save E-Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
