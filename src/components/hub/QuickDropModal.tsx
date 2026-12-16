import React, { useState } from 'react';
import { Send, Image as ImageIcon, Copy, Check, Trash2, X } from 'lucide-react';
import { QuickDropItem } from '../../types/hub';

interface QuickDropModalProps {
  items: QuickDropItem[];
  onUpdateItems: (items: QuickDropItem[]) => void;
  onClose: () => void;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const QuickDropModal: React.FC<QuickDropModalProps> = ({
  items,
  onUpdateItems,
  onClose,
}) => {
  const [textInput, setTextInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const item: QuickDropItem = {
      id: 'qd_' + Date.now(),
      kind: 'text',
      content: textInput.trim(),
      createdAt: new Date().toISOString(),
    };
    onUpdateItems([item, ...items].slice(0, 20));
    setTextInput('');
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: QuickDropItem[] = [];
    for (const file of Array.from(files).slice(0, 6)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await compressImageFile(file);
        added.push({
          id: 'qd_img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
          kind: 'image',
          content: dataUrl,
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Ignore broken image
      }
    }
    if (added.length > 0) {
      onUpdateItems([...added, ...items].slice(0, 20));
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      await handleFiles(files);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-4 space-y-3 shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">⚡ Trạm Quăng Nhanh</h3>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateItems([])}
                className="text-xs font-semibold text-rose-600 cursor-pointer"
              >
                Dọn trạm
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSendText} className="space-y-2">
          <textarea
            rows={2}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onPaste={handlePaste}
            placeholder="Dán chữ, link hoặc Ctrl+V ảnh chụp màn hình..."
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#E85627]"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5 text-[#E85627]" />
              <span>Chọn ảnh</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
            <button
              type="submit"
              className="px-4 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Lưu nhanh</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Trạm đang trống.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-2"
              >
                {item.kind === 'image' ? (
                  <img
                    src={item.content}
                    alt="Ảnh quăng nhanh"
                    onClick={() => setPreviewImg(item.content)}
                    className="max-h-36 rounded-lg object-contain cursor-zoom-in"
                  />
                ) : (
                  <p className="text-xs text-slate-800 break-all whitespace-pre-wrap flex-1">
                    {item.content}
                  </p>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {item.kind === 'text' && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(item.content);
                        setCopiedId(item.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-[#E85627]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateItems(items.filter((i) => i.id !== item.id))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-60 bg-black/85 flex items-center justify-center p-4"
        >
          <img src={previewImg} alt="Xem toàn màn hình" className="max-w-full max-h-full rounded-xl" />
        </div>
      )}
    </div>
  );
};
