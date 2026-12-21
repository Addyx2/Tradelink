"use client";

import { useEffect, useRef, useState } from "react";
import { ACCEPTED_FILES, MAX_FILE_BYTES } from "@/lib/workflow/upload-limits";

interface Upload {
  key: number;
  name: string;
  progress: number;
  id?: string;
  error?: string;
}

async function call(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "The upload failed. Please try again.");
  }
  return response;
}

async function send(file: File, onProgress: (percent: number) => void): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
  }
  const start = await call("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, sizeBytes: file.size }),
  });
  const { id, chunks, chunkBytes } = (await start.json()) as { id: string; chunks: number; chunkBytes: number };
  for (let index = 0; index < chunks; index += 1) {
    await call(`/api/files/${id}/chunks/${index}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: file.slice(index * chunkBytes, (index + 1) * chunkBytes),
    });
    onProgress(Math.round(((index + 1) / chunks) * 100));
  }
  await call(`/api/files/${id}/complete`, { method: "POST" });
  return id;
}

/** Uploads files as soon as they are chosen and adds their ids to the surrounding form as "fileIds". */
export function FileUpload({ label = "Files", required = false }: { label?: string; required?: boolean }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);

  const uploading = uploads.some((upload) => !upload.id && !upload.error);
  const ready = uploads.filter((upload) => upload.id);

  // The browser refuses to submit the form while this message is set.
  useEffect(() => {
    input.current?.setCustomValidity(uploading ? "Please wait for the upload to finish." : required && ready.length === 0 ? "Please add a file." : "");
  }, [uploading, required, ready.length]);

  useEffect(() => {
    const form = input.current?.form;
    const clear = () => setUploads([]);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  function add(files: FileList) {
    for (const file of Array.from(files)) {
      const key = nextKey.current++;
      const patch = (change: Partial<Upload>) => setUploads((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
      setUploads((current) => [...current, { key, name: file.name, progress: 0 }]);
      send(file, (progress) => patch({ progress })).then(
        (id) => patch({ id, progress: 100 }),
        (error: Error) => patch({ error: error.message }),
      );
    }
  }

  return (
    <div>
      <label className="block text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPTED_FILES}
          className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-700"
          onChange={(event) => {
            if (event.target.files) {
              add(event.target.files);
            }
            event.target.value = "";
          }}
        />
        <span className="mt-1 block text-xs text-slate-500">PDF, image, Word, Excel, CSV, GeoJSON, KML or ZIP, up to 25 MB each.</span>
      </label>
      {ready.map((upload) => (
        <input key={upload.key} type="hidden" name="fileIds" value={upload.id} />
      ))}
      <ul className="mt-2 space-y-1 text-sm">
        {uploads.map((upload) => (
          <li key={upload.key} className="flex items-center justify-between gap-3 text-slate-600">
            <span className="truncate">
              {upload.name}
              {upload.error ? <span className="text-rose-700"> · {upload.error}</span> : upload.id ? <span className="text-emerald-700"> · Uploaded</span> : ` · ${upload.progress}%`}
            </span>
            {upload.id || upload.error ? (
              <button type="button" className="text-slate-500 hover:text-slate-900" onClick={() => setUploads((current) => current.filter((item) => item.key !== upload.key))}>
                Remove<span className="sr-only"> {upload.name}</span>
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
