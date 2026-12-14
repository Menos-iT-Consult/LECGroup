import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { CheckCircle2, ImagePlus, UploadCloud, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

type UploadStatus = 'ready' | 'uploading' | 'uploaded' | 'failed';
type UploadItem = { file: File; status: UploadStatus; error?: string };

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);
const maxImageSize = 10 * 1024 * 1024;

function fileError(file: File): string | undefined {
  if (!imageTypes.has(file.type)) return 'Unsupported image type.';
  if (file.size > maxImageSize) return 'Image exceeds 10 MB.';
  return undefined;
}

export function AdminGallery({ albums, nextSortOrder, onUploaded }: {
  albums: string[];
  nextSortOrder: number;
  onUploaded: () => Promise<void>;
}) {
  const [album, setAlbum] = useState('');
  const [items, setItems] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const updateItem = (index: number, update: Partial<UploadItem>) => {
    setItems(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...update } : item));
  };

  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files || []);
    setItems(files.map(file => {
      const validationError = fileError(file);
      return { file, status: validationError ? 'failed' : 'ready', error: validationError };
    }));
    setMessage('');
    setError('');
    event.currentTarget.value = '';
  };

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const albumName = album.trim();
    if (!albumName) {
      setError('Enter an album name before uploading.');
      return;
    }
    if (albumName.length > 120) {
      setError('Album names must be 120 characters or fewer.');
      return;
    }

    const queued = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => fileError(item.file) === undefined && item.status !== 'uploaded');
    if (!queued.length) {
      setError('Choose at least one valid image to upload.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    let nextIndex = 0;
    let successCount = 0;
    let failureCount = 0;

    const uploadNext = async () => {
      while (nextIndex < queued.length) {
        const queueIndex = nextIndex++;
        const { item, index } = queued[queueIndex];
        updateItem(index, { status: 'uploading', error: undefined });
        try {
          const presigned = await api<{
            uploadUrl: string;
            publicUrl: string;
            uploadHeaders: Record<string, string>;
          }>('/api/admin/uploads/presign', {
            method: 'POST',
            body: JSON.stringify({ fileName: item.file.name, contentType: item.file.type })
          });
          const response = await fetch(presigned.uploadUrl, {
            method: 'PUT',
            headers: presigned.uploadHeaders,
            body: item.file,
            mode: 'cors'
          });
          if (!response.ok) throw new Error(`Image upload failed (${response.status}).`);

          await api('/api/admin/content/media_items', {
            method: 'POST',
            body: JSON.stringify({
              title: item.file.name.replace(/\.[^.]+$/, '').slice(0, 200),
              image_url: presigned.publicUrl,
              category: albumName,
              caption: '',
              sort_order: nextSortOrder + queueIndex,
              published: true
            })
          });
          successCount += 1;
          updateItem(index, { status: 'uploaded' });
        } catch (uploadError: unknown) {
          failureCount += 1;
          updateItem(index, { status: 'failed', error: errorMessage(uploadError) });
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: Math.min(3, queued.length) }, () => uploadNext()));
      if (!successCount) {
        setError(`None of the selected images could be added. ${failureCount} failed; see the file list for details.`);
        return;
      }
      try {
        await onUploaded();
      } catch (refreshError: unknown) {
        setError(`Photos were uploaded, but the album list could not refresh. ${errorMessage(refreshError)}`);
      }
      setMessage(`${successCount} image${successCount === 1 ? '' : 's'} added to “${albumName}”.${failureCount ? ` ${failureCount} failed; see the file list for details.` : ''}`);
    } catch (uploadError: unknown) {
      setError(errorMessage(uploadError));
    } finally {
      setBusy(false);
    }
  };

  const queuedCount = items.filter(item => fileError(item.file) === undefined && item.status !== 'uploaded').length;

  return (
    <form onSubmit={upload} className="card grid gap-4 p-5">
      <div>
        <h3 className="text-lg font-black">Upload photos to an album</h3>
        <p className="mt-1 text-sm text-slate-500">Choose an existing album or enter a new name. Select multiple images to upload them together; each image can be up to 10 MB.</p>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {message && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</div>}
      <label className="grid gap-1 text-sm font-bold">
        Album name
        <input
          className="input"
          list="gallery-albums"
          maxLength={120}
          value={album}
          onChange={event => setAlbum(event.target.value)}
          placeholder="e.g. Accra Summit 2026"
          required
        />
        <datalist id="gallery-albums">{albums.map(name => <option key={name} value={name} />)}</datalist>
      </label>
      <label className="grid gap-2 text-sm font-bold">
        Select images
        <span className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-slate-600">
          <ImagePlus size={24} aria-hidden="true" />
          <span className="min-w-0 flex-1">Choose multiple image files</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" multiple onChange={selectFiles} />
        </span>
      </label>
      {items.length > 0 && (
        <ul className="grid max-h-64 gap-2 overflow-y-auto" aria-label="Selected upload files">
          {items.map((item, index) => (
            <li key={`${item.file.name}-${index}`} className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              {item.status === 'uploaded'
                ? <CheckCircle2 size={17} className="shrink-0 text-emerald-700" aria-label="Uploaded" />
                : item.status === 'failed'
                  ? <X size={17} className="shrink-0 text-red-600" aria-label="Upload failed" />
                  : <UploadCloud size={17} className={`shrink-0 ${item.status === 'uploading' ? 'animate-pulse text-emerald-700' : 'text-slate-400'}`} aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate" title={item.file.name}>{item.file.name}</span>
              <span className={`shrink-0 text-xs ${item.status === 'failed' ? 'text-red-700' : 'text-slate-500'}`}>
                {item.error || (item.status === 'uploading' ? 'Uploading…' : item.status === 'uploaded' ? 'Done' : `${(item.file.size / 1024 / 1024).toFixed(1)} MB`)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <button className="btn btn-primary" disabled={busy || queuedCount === 0}>
        {busy ? 'Uploading photos…' : `Upload ${queuedCount || ''} photo${queuedCount === 1 ? '' : 's'}`}
      </button>
    </form>
  );
}
