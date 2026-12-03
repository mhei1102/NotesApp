import { useState } from 'react';
import { applyPaperChoice, COVER_COLORS, pageSize } from '../../model/paper';
import { CardsIcon } from '../b12Icons';
import type { NotebookKind, Paper, PaperColor } from '../../model/types';
import { BOARD_SIZE } from '../../ink';
import { BoardIcon } from '../b12bIcons';
import type { Repo } from '../../store';
import { CoverPicker, type CoverValue } from '../common/Cover';
import { Sheet } from '../common/Overlay';
import { PaperColorSwatches, resolveSize, SizePicker, templateSize, type SizePick } from '../common/Swatches';
import { pickChoice, TemplatePicker, type PaperPick } from '../common/TemplatePicker';
import { useCustomTemplates } from '../customTemplates';
import { DocImportIcon, FolderIcon, NotebookIcon } from '../icons';
import { useImagePicker, usePdfPicker } from '../pdfFlows';
import { ImagePageIcon } from '../paperIcons';
import { S } from '../strings';

export interface NewNotebookChoice {
  title: string; w: number; h: number; paper: Paper; cover: CoverValue; kind?: NotebookKind;
}

export function NewSheet({ repo, onClose, onNotebook, onFolder, onImport }: {
  repo: Repo; onClose(): void; onNotebook(c: NewNotebookChoice): void; onFolder(name: string): void;
  onImport(files: File[]): void;
}) {
  const picker = usePdfPicker((files) => { onImport(files); onClose(); });
  const imgPicker = useImagePicker((files) => { onImport(files); onClose(); });
  const customs = useCustomTemplates(repo);
  const [kind, setKind] = useState<'notebook' | 'folder'>('notebook');
  const [title, setTitle] = useState('');
  const [size, setSize] = useState<SizePick>({ id: 'a4', landscape: false });
  const [pick, setPick] = useState<PaperPick>({ template: 'ruled' });
  const [color, setColor] = useState<PaperColor>('white');
  const [cover, setCover] = useState<CoverValue>({ color: COVER_COLORS[4], design: 'plain' });
  const dims = resolveSize(size);

  const submit = () => {
    if (kind === 'folder') onFolder(title.trim() || S.newFolderName);
    else {
      const paper = applyPaperChoice({ template: 'blank', color }, pickChoice(pick, color));
      onNotebook({ title: title.trim() || S.untitled, ...dims, paper, cover });
    }
    onClose();
  };

  return (
    <Sheet onClose={onClose} label={S.add}>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={kind === 'notebook'} onClick={() => setKind('notebook')}>
          <NotebookIcon /><span>{S.newNotebook}</span>
        </button>
        <button type="button" role="tab" aria-selected={kind === 'folder'} onClick={() => setKind('folder')}>
          <FolderIcon /><span>{S.newFolder}</span>
        </button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input className="text-field" autoFocus value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'folder' ? S.newFolderName : S.untitled} aria-label={kind === 'folder' ? S.name : S.title} />
        {kind === 'notebook' && <>
          <button type="button" className="menu-item import-row" onClick={picker.open}>
            <DocImportIcon /><span>{S.importPdf}</span>
          </button>
          <button type="button" className="menu-item import-row" onClick={imgPicker.open}>
            <ImagePageIcon /><span>{S.importImages}</span>
          </button>
          <button type="button" className="menu-item import-row" onClick={() => {
            onNotebook({ title: title.trim() || S.studySetName, ...pageSize('tablet', true), paper: { template: 'flashcard', color }, cover });
            onClose();
          }}><CardsIcon /><span>{S.newStudySet}</span></button>
          <button type="button" className="menu-item import-row" onClick={() => {
            onNotebook({ title: title.trim() || S.whiteboard, w: BOARD_SIZE, h: BOARD_SIZE, paper: { template: 'dots', color: color === 'dark' || color === 'cream' || color === 'grey' ? color : 'white' }, cover, kind: 'board' });
            onClose();
          }}><BoardIcon /><span>{S.newWhiteboard}</span></button>
          <div className="new-options">
            <SizePicker value={size} onChange={setSize} />
            <TemplatePicker value={pick} color={color} size={dims} customs={customs}
            onPick={(p) => { setPick(p); if (p.custom) setSize(templateSize(p.custom)); }} />
            <PaperColorSwatches value={color} onChange={setColor} />
            <CoverPicker value={cover} onChange={setCover} />
          </div>
        </>}
        {picker.input}
        {imgPicker.input}
        {customs.node}
        <div className="sheet-actions">
          <button type="button" className="pill" onClick={onClose}>{S.cancel}</button>
          <button type="submit" className="pill primary">{S.create}</button>
        </div>
      </form>
    </Sheet>
  );
}
