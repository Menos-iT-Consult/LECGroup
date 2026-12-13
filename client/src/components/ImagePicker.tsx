import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { ImagePlus, UploadCloud } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

type ImagePickerProps = {
  name: string;
  defaultValue?: string;
  required?: boolean;
  label?: string;
};

export function ImagePicker({ name, defaultValue = '', required = false, label = 'Image' }: ImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const upload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('The image must be 10 MB or smaller.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const presigned = await api<{
        uploadUrl: string;
        publicUrl: string;
        uploadHeaders: Record<string, string>;
      }>('/api/admin/uploads/presign', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, contentType: file.type })
      });
      const uploadResponse = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: presigned.uploadHeaders,
        body: file,
        mode: 'cors'
      });
      if (!uploadResponse.ok) throw new Error('The image upload failed.');
      setValue(presigned.publicUrl);
      setFileName(file.name);
    } catch (uploadError: unknown) {
      setError(errorMessage(uploadError));
    } finally {
      setBusy(false);
    }
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    void upload(event.target.files?.[0]);
  };
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    void upload(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="image-picker">
      <input type="hidden" name={name} value={value} />
      <label
        className={`image-picker-dropzone ${dragging ? 'dragging' : ''}`}
        onDragEnter={event => { event.preventDefault(); setDragging(true); }}
        onDragOver={event => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          required={required && !value}
          onChange={onChange}
          aria-label={`Choose ${label.toLowerCase()}`}
        />
        {value ? (
          <img src={value} alt="" className="image-picker-preview" />
        ) : (
          <ImagePlus size={28} aria-hidden="true" />
        )}
        <span>
          <b>{busy ? 'Uploading...' : value ? 'Replace image' : `Choose ${label.toLowerCase()}`}</b>
          <small>{fileName || 'or drag and drop an image here (10 MB max)'}</small>
        </span>
        <UploadCloud size={20} aria-hidden="true" />
      </label>
      {error && <p className="image-picker-error" role="alert">{error}</p>}
    </div>
  );
}
