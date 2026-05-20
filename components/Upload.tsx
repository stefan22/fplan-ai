import { CheckCircle2, ImageIcon, UploadIcon } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

import {
  ALLOWED_UPLOAD_ACCEPT,
  ALLOWED_UPLOAD_MIME_TYPES,
  PROGRESS_INCREMENT,
  PROGRESS_INTERVAL_MS,
  REDIRECT_DELAY_MS,
} from '../lib/constants';

interface UploadProps {
  onComplete?: (base64Data: string) => void;
}

const isPdfFile = (file: File) =>
  file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

const isAllowedUploadFile = (file: File) => {
  if (
    ALLOWED_UPLOAD_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number]
    )
  ) {
    return true;
  }

  return /\.(jpe?g|png|webp|pdf)$/i.test(file.name);
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onloadend = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });

const Upload = ({ onComplete }: UploadProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [pdfPageWarning, setPdfPageWarning] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const { isSignedIn } = useOutletContext<AuthContext>();

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const startProgressAnimation = useCallback(
    (base64Data: string) => {
      setIsConvertingPdf(false);
      setProgress(0);

      intervalRef.current = setInterval(() => {
        setProgress((prev) => {
          const next = prev + PROGRESS_INCREMENT;
          if (next >= 100) {
            if (intervalRef.current) {
              clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            timeoutRef.current = setTimeout(() => {
              onComplete?.(base64Data);
              timeoutRef.current = null;
            }, REDIRECT_DELAY_MS);
            return 100;
          }
          return next;
        });
      }, PROGRESS_INTERVAL_MS);
    },
    [onComplete]
  );

  const processFile = useCallback(
    async (selectedFile: File) => {
      if (!isSignedIn) {
        return;
      }

      if (!isAllowedUploadFile(selectedFile)) {
        setUploadError('Please upload a JPG, PNG, WebP, or PDF floor plan.');
        return;
      }

      setUploadError(null);
      setPdfPageWarning(null);
      setFile(selectedFile);
      setProgress(0);

      try {
        let base64Data: string;

        const { normalizeToRenderSquare } = await import('../lib/normalizeImage');

        if (isPdfFile(selectedFile)) {
          setIsConvertingPdf(true);
          const { pdfToImageDataUrl } = await import('../lib/pdfToImage');
          const result = await pdfToImageDataUrl(selectedFile);
          base64Data = result.dataUrl;

          if (result.pageCount > 1) {
            setPdfPageWarning(
              'This PDF has multiple pages. Only page 1 will be used.'
            );
          }
        } else {
          const rawDataUrl = await readFileAsDataUrl(selectedFile);
          base64Data = await normalizeToRenderSquare(rawDataUrl);
        }

        startProgressAnimation(base64Data);
      } catch (error) {
        setFile(null);
        setProgress(0);
        setIsConvertingPdf(false);
        setUploadError(
          error instanceof Error ? error.message : 'Failed to process file.'
        );
      }
    },
    [isSignedIn, startProgressAnimation]
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      return;
    }
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (!isSignedIn) {
      return;
    }

    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      void processFile(droppedFile);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isSignedIn) {
      return;
    }

    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      void processFile(selectedFile);
    }
  };

  const statusText =
    isConvertingPdf ? 'Converting PDF...'
    : progress < 100 ? 'Analysing Floor Plan...'
    : 'Redirecting...';

  return (
    <div className="upload">
      {!file ?
        <div
          className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}>
          <input
            type="file"
            className="drop-input"
            accept={ALLOWED_UPLOAD_ACCEPT}
            disabled={!isSignedIn}
            onChange={handleChange}
          />

          <div className="drop-content">
            <div className="drop-icon">
              <UploadIcon size={20} />
            </div>
            <p>
              {isSignedIn ?
                'Click to upload or just drag and drop'
              : 'Sign in or sign up  to upload a file'}
            </p>
            <p className="help">
              Maximum file size 50 MB. PDFs: single-page floor plans only.
            </p>
            {uploadError ?
              <p className="help text-red-400">{uploadError}</p>
            : null}
          </div>
        </div>
      : <div className="upload-status">
          <div className="status-content">
            <div className="status-icon">
              {progress === 100 && !isConvertingPdf ?
                <CheckCircle2 className="check" />
              : <ImageIcon className="image" />}
            </div>

            <h3>{file.name}</h3>

            {pdfPageWarning ?
              <p className="help">{pdfPageWarning}</p>
            : null}

            <div className="progress">
              <div
                className="bar"
                style={{ width: `${isConvertingPdf ? 0 : progress}%` }}
              />

              <p className="status-text">{statusText}</p>
            </div>
          </div>
        </div>
      }
    </div>
  );
};
export default Upload;
