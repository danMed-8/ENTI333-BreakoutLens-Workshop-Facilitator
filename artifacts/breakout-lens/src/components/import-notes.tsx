import { useRef, useState } from "react";
import { Loader2, FileInput, Eye, EyeOff } from "lucide-react";
import { useImportRoomNotes } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { apiErrorMessage } from "@/components/demo-panel";
import { btnPrimary, field } from "@/components/shell";
import { newImportId } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

const MAX = 60000, PART = 4000;

export function ImportNotes({ code, roomId, interventionId, questionLabel, onUpdate }: { code: string; roomId: string; interventionId?: string; questionLabel?: string; onUpdate: (nw: Workshop) => void }) {
  const { toast } = useToast();
  const imp = useImportRoomNotes();
  const [content, setContent] = useState("");
  const [label, setLabel] = useState("");
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const importId = useRef(newImportId());
  const parts = Math.max(1, Math.ceil(content.length / PART));
  const edit = (fn: () => void) => { fn(); if (!imp.isPending) importId.current = newImportId(); };

  const save = () => {
    if (!content.trim() || content.length > MAX || imp.isPending) return;
    setErr(null);
    imp.mutate({ code, roomId, data: { content, sourceLabel: label.trim() || undefined, importId: importId.current, interventionId } }, {
      onSuccess: (nw) => { const savedParts=nw.rooms.find(r=>r.id===roomId)?.submissions.filter(s=>s.importId===importId.current).length||1; onUpdate(nw); setContent(""); setLabel(""); setPreview(false); importId.current = newImportId(); toast({ title: "Notes imported", description: savedParts > 1 ? `Saved in ${savedParts} parts.` : undefined }); },
      onError: (e) => setErr(apiErrorMessage(e, "Import failed. Your text is kept; try again.")),
    });
  };

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }} data-testid="form-import-notes">
      <p className="text-xs text-muted-foreground">Paste notes or a transcript from a call or meeting. They are saved as-is, speaker labels included, and the coach reads them like any other note. No AI is used to import.</p>
      <label className="block"><span className="text-xs font-medium text-muted-foreground">Source label (optional)</span>
        <input data-testid="input-import-label" disabled={imp.isPending} maxLength={120} value={label} onChange={(e) => edit(() => setLabel(e.target.value))} placeholder="Zoom Call Notes" className={`${field} mt-1`} /></label>
      <label className="block"><span className="text-xs font-medium text-muted-foreground flex justify-between">Notes<span className="font-mono">{content.length.toLocaleString()}/{MAX.toLocaleString()}</span></span>
        <textarea data-testid="input-import-content" disabled={imp.isPending} rows={6} value={content} onChange={(e) => edit(() => setContent(e.target.value))} placeholder={"Priya: We should test pricing first.\nSam: Agreed, but onboarding drops off at step two."} className={`${field} mt-1 resize-y font-mono text-xs`} /></label>
      {content.length > MAX && <p role="alert" className="text-sm text-destructive">These notes exceed 60,000 characters. Split them into smaller imports; nothing has been saved or truncated.</p>}
      {questionLabel && <p className="text-xs text-accent">Linked to: {questionLabel}</p>}
      {content.trim() && (
        <div>
          <button type="button" onClick={() => setPreview(!preview)} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1" data-testid="button-preview-import">{preview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{preview ? "Hide preview" : "Preview"} · about {parts} part{parts === 1 ? "" : "s"}</button>
          {preview && <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-secondary/60 p-3 text-xs whitespace-pre-wrap font-mono" data-testid="text-import-preview">{content}</pre>}
        </div>
      )}
      {err && <p role="alert" className="text-sm text-destructive" data-testid="error-import">{err}</p>}
      <button type="submit" disabled={!content.trim() || content.length > MAX || imp.isPending} className={`${btnPrimary} w-full sm:w-auto`} data-testid="button-import-notes">{imp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileInput className="h-4 w-4" />}Save imported notes</button>
    </form>
  );
}
