import { BookmarkToggle, useWorkspace } from "../components/WorkspaceContext";
import { Link, useSearchParams } from "react-router";
import { useState, useEffect } from 'react';
import { Trash2, Download, Link as LinkIcon, FileText, Image, Upload } from 'lucide-react';
import { backendFetch, openPrivateFile } from '@/lib/apiClient';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../components/ui/dialog';

const apiBaseUrl = import.meta.env.VITE_API_URL || "";

export default function DocumentsPage() {
  const { refresh } = useWorkspace();
  const [params] = useSearchParams();
  const recent = params.get("recent") === "7d";
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isUploadOpen, setIsUploadOpen] = useState(params.has("upload"));
  const [uploadForm, setUploadForm] = useState({
    title: '',
    description: '',
    documentType: 'note',
    externalLink: '',
    tags: '',
    file: null,
  });
  const [uploading, setUploading] = useState(false);

  // Load documents on mount
  useEffect(() => {
    loadDocuments();
  }, [recent]);

  async function loadDocuments() {
    setLoading(true);
    setError(null);
    try {
      const res = await backendFetch(recent ? '/documents?recent=7d' : '/documents');
      setDocuments(res.documents || []);
    } catch (e) {
      setError(e?.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!uploadForm.title) {
      setError('Title is required');
      return;
    }

    if (!uploadForm.file && !uploadForm.externalLink) {
      setError('Please select a file or provide a link');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('title', uploadForm.title);
      formData.append('description', uploadForm.description);
      formData.append('document_type', uploadForm.documentType);
      formData.append('external_link', uploadForm.externalLink);
      formData.append('tags', uploadForm.tags);
      
      if (uploadForm.file) {
        formData.append('file', uploadForm.file);
      }

      const res = await backendFetch('/documents', {
        method: 'POST',
        body: formData,
      });

      setDocuments([res.document, ...documents]);
      setUploadForm({
        title: '',
        description: '',
        documentType: 'note',
        externalLink: '',
        tags: '',
        file: null,
      });
      setIsUploadOpen(false);
    } catch (e) {
      setError(e?.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      await backendFetch(`/documents/${id}`, { method: 'DELETE' });
      refresh();
      setDocuments(documents.filter(doc => doc.id !== id));
    } catch (e) {
      setError(e?.message || 'Failed to delete document');
    }
  }

  function getDocumentIcon(doc) {
    if (doc.is_link) return <LinkIcon className="w-5 h-5" />;
    if (doc.file_type?.startsWith('image')) return <Image className="w-5 h-5" />;
    return <FileText className="w-5 h-5" />;
  }

  function getDocumentUrl(doc) {
    if (doc.is_link) return /^https?:\/\//i.test(doc.external_link) ? doc.external_link : null;
    if (!doc.file_path) return null;

    if (doc.file_path.startsWith("http://") || doc.file_path.startsWith("https://")) {
      return doc.file_path;
    }

    const path = doc.file_path.startsWith("/") ? doc.file_path : `/${doc.file_path}`;
    return apiBaseUrl ? `${apiBaseUrl}${path}` : path;
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-[#D4AF37]">My Documents & Notes</h1>
        <Button onClick={() => setIsUploadOpen(true)} className="gap-2">
          <Upload className="w-4 h-4" /> Upload
        </Button>
      </div>

      {recent && <p className="mb-4 text-white">Past 7 days ? <Link className="underline" to="/dashboard/documents">Show all documents</Link></p>}
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8">Loading documents...</div>
      ) : documents.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-gray-500 mb-4">{recent ? 'No uploads in the past 7 days.' : 'No documents yet. Upload your first document!'}</p>
          <Button onClick={() => setIsUploadOpen(true)} variant="outline">
            Upload Document
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {documents.map((doc) => (
            <Card key={doc.id} className="p-4 hover:shadow-lg transition-shadow">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-4 flex-1 [overflow-wrap:anywhere]">
                  <div className="p-2 bg-blue-100 rounded">
                    {getDocumentIcon(doc)}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">{doc.title}</h3>
                    {doc.description && (
                      <p className="text-gray-600 text-sm mt-1">{doc.description}</p>
                    )}
                    <div className="flex gap-2 mt-2">
                      {doc.document_type && (
                        <span className="inline-block px-2 py-1 bg-gray-200 text-gray-700 text-xs rounded">
                          {doc.document_type}
                        </span>
                      )}
                      {doc.tags && (
                        <span className="inline-block px-2 py-1 bg-blue-200 text-blue-700 text-xs rounded">
                          {doc.tags}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mt-2">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <BookmarkToggle documentId={doc.id}/>
                  {getDocumentUrl(doc) && (
                    <a
                      href={getDocumentUrl(doc)}
                      onClick={event => {
                        if (!doc.is_link && doc.file_path?.startsWith("/uploads/")) {
                          event.preventDefault();
                          openPrivateFile(doc.file_path);
                        }
                      }}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 text-blue-600 hover:bg-blue-100 rounded"
                      title="Open"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="p-2 text-red-600 hover:bg-red-100 rounded"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Document or Add Link</DialogTitle>
            <DialogDescription>
              Upload PDFs, images, or documents. Or paste a Google Drive or external link.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Title *</label>
              <Input
                value={uploadForm.title}
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, title: e.target.value })
                }
                placeholder="e.g., DBMS Notes"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <Input
                value={uploadForm.description}
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, description: e.target.value })
                }
                placeholder="Optional description"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <select
                value={uploadForm.documentType}
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, documentType: e.target.value })
                }
                className="w-full border rounded px-3 py-2"
              >
                <option value="note">Note</option>
                <option value="lecture">Lecture</option>
                <option value="assignment">Assignment</option>
                <option value="project">Project</option>
                <option value="exam">Exam</option>
                <option value="reference">Reference</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Tags</label>
              <Input
                value={uploadForm.tags}
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, tags: e.target.value })
                }
                placeholder="e.g., DBMS, SQL, Database"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Upload File</label>
              <input
                type="file"
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })
                }
                accept=".pdf,.jpg,.jpeg,.png,.gif,.doc,.docx,.txt"
                className="w-full border rounded px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Or Add External Link</label>
              <Input
                value={uploadForm.externalLink}
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, externalLink: e.target.value })
                }
                placeholder="e.g., https://drive.google.com/..."
              />
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={uploading}>
                {uploading ? 'Uploading...' : 'Upload'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
