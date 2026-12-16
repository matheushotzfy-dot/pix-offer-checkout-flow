import { useEffect, useMemo, useRef } from "react";
import { Paperclip, X } from "lucide-react";
import { validateImage } from "@/lib/support";

export interface ImagePickerProps {
  file: File | null;
  onChange: (file: File | null) => void;
  onError: (msg: string) => void;
}

/** Seleção opcional de foto com prévia e remoção. */
export const ImagePicker = ({ file, onChange, onError }: ImagePickerProps) => {
  const ref = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    const err = validateImage(f);
    if (err) { onError(err); return; }
    onChange(f);
  };

  return (
    <div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {preview ? (
        <div className="flex items-center gap-2">
          <img src={preview} alt="Prévia da foto anexada" className="h-12 w-12 rounded-md border border-border object-cover" />
          <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-destructive">
            <X className="h-3.5 w-3.5" /> Remover foto
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary">
          <Paperclip className="h-3.5 w-3.5" /> Anexar foto <span className="font-normal">(opcional, até 5 MB)</span>
        </button>
      )}
    </div>
  );
};
