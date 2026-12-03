import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import { PdfImportError, readPdfFile, type PdfPageSpec } from '../pdf/import';
import type { Asset } from '../model/types';
import { Sheet } from './common/Overlay';
import { Progress } from './common/Progress';
import { S } from './strings';

type ImportState = { value: number } | { error: string } | null;

export const isPdfFile = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

const errorText = (e: unknown) => (e instanceof PdfImportError && e.kind === 'encrypted' ? S.pdfEncrypted : S.pdfInvalid);

function ImportSheet({ state, onClose }: { state: NonNullable<ImportState>; onClose(): void }) {
  const failed = 'error' in state;
  return (
    <Sheet onClose={failed ? onClose : () => undefined} label={S.importPdf}>
      {failed ? (
        <>
          <p className="confirm-text">{state.error}</p>
          <div className="sheet-actions">
            <button type="button" className="pill primary" onClick={onClose}>{S.ok}</button>
          </div>
        </>
      ) : (
        <>
          <p className="sheet-note">{S.importing}…</p>
          <Progress value={state.value} label={S.importing} />
        </>
      )}
    </Sheet>
  );
}

/**
 * Runs PDF files through `each` one by one with a progress sheet; stops at the first broken
 * file and shows why. `sheet` must be rendered by the caller.
 */
export function usePdfImport() {
  const [state, setState] = useState<ImportState>(null);
  const running = useRef(false);
  const run = useCallback(async (files: File[], each: (r: { asset: Asset; pages: PdfPageSpec[] }, f: File) => Promise<void>) => {
    const pdfs = files.filter(isPdfFile);
    if (pdfs.length === 0 || running.current) return;
    running.current = true;
    setState({ value: 0 });
    let i = 0;
    try {
      for (; i < pdfs.length; i++) {
        const r = await readPdfFile(pdfs[i], (x) => setState({ value: (i + x * 0.9) / pdfs.length }));
        await each(r, pdfs[i]);
      }
      setState(null);
    } catch (e) {
      setState({ error: `「${pdfs[i]?.name ?? ''}」${errorText(e)}` });
    } finally {
      running.current = false;
    }
  }, []);
  const sheet = state ? <ImportSheet state={state} onClose={() => setState(null)} /> : null;
  return { run, sheet };
}

/** Hidden multi-file PDF picker; `open()` must be called from a tap. */
export const usePdfPicker = (onFiles: (files: File[]) => void) => useFilePicker(onFiles, 'application/pdf');
/** Hidden multi-file image picker. */
export const useImagePicker = (onFiles: (files: File[]) => void) => useFilePicker(onFiles, 'image/*');

function useFilePicker(onFiles: (files: File[]) => void, accept: string) {
  const ref = useRef<HTMLInputElement>(null);
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  const input = <input ref={ref} type="file" accept={accept} multiple hidden onChange={onChange} />;
  return { input, open: () => ref.current?.click() };
}
