import React, { useState } from 'react';
import { FolderOpen, Plus, Search, Copy, Check, Trash2, ExternalLink, Edit3 } from 'lucide-react';
import { DocItem } from '../../types/hub';

interface DocsVaultModuleProps {
  docs: DocItem[];
  onUpdateDocs: (docs: DocItem[]) => void;
}

function detectSourceName(url: string): { host: string; label: string } {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, '').toLowerCase();
    if (h.includes('drive.google')) return { host: u.hostname, label: 'Google Drive' };
    if (h.includes('canva.com')) return { host: u.hostname, label: 'Canva' };
    if (h.includes('notebooklm')) return { host: u.hostname, label: 'NotebookLM' };
    if (h.includes('notion')) return { host: u.hostname, label: 'Notion' };
    return { host: u.hostname, label: h };
  } catch {
    return { host: '', label: 'Web' };
  }
}

export const DocsVaultModule: React.FC<DocsVaultModuleProps> = ({
  docs,
  onUpdateDocs,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Tất cả');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeDocs = docs.filter((d) => !d.deletedAt);
  const categories = ['Tất cả', ...Array.from(new Set(activeDocs.map((d) => d.category || 'Chưa phân loại')))];

  const filtered = activeDocs.filter((d) => {
    if (catFilter !== 'Tất cả' && (d.category || 'Chưa phân loại') !== catFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.title.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.sourceName.toLowerCase().includes(q)
    );
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    let cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = 'https://' + cleanUrl;
    }
    const { label } = detectSourceName(cleanUrl);
    if (editingId) {
      onUpdateDocs(
        docs.map((d) =>
          d.id === editingId
            ? {
                ...d,
                title: title.trim(),
                url: cleanUrl,
                category: category.trim() || 'Chung',
                sourceName: label,
              }
            : d
        )
      );
    } else {
      const item: DocItem = {
        id: 'doc_' + Date.now(),
        title: title.trim(),
        url: cleanUrl,
        category: category.trim() || 'Chung',
        sourceName: label,
        createdAt: new Date().toISOString(),
      };
      onUpdateDocs([item, ...docs]);
    }
    setTitle('');
    setUrl('');
    setCategory('');
    setEditingId(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tài liệu, mục, nguồn..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-brand-primary"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setTitle('');
            setUrl('');
            setCategory('');
            setShowForm((v) => !v);
          }}
          className="px-3 py-1.5 bg-gradient-to-r from-brand-primary to-brand-secondary text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Lưu link</span>
        </button>
      </div>

      {categories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === cat
                  ? 'bg-brand-primary text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-xl border border-brand-border p-3.5 space-y-2.5 shadow-xs"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên tài liệu (VD: Slide Kinh tế vĩ mô)"
            className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-primary"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Link Drive, Canva, NotebookLM..."
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-primary"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Mục phân loại (VD: Slide, Đề cương)"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-primary"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold text-white bg-brand-primary rounded-lg cursor-pointer"
            >
              {editingId ? 'Lưu thay đổi' : 'Lưu vào tủ'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Tủ tài liệu trống. Bấm "Lưu link" để lưu Drive, Canva, NotebookLM...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((doc) => {
            const { host } = detectSourceName(doc.url);
            return (
              <div
                key={doc.id}
                className="bg-white rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-2 shadow-2xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {host ? (
                      <img
                        src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`}
                        alt={doc.sourceName}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4"
                      />
                    ) : (
                      <FolderOpen className="w-4 h-4 text-brand-primary" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-slate-900 hover:text-brand-primary line-clamp-1 flex items-center gap-1"
                    >
                      <span className="truncate">{doc.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
                    </a>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {doc.category} · {doc.sourceName}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(doc.url);
                      setCopiedId(doc.id);
                      setTimeout(() => setCopiedId(null), 1800);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Copy link"
                  >
                    {copiedId === doc.id ? (
                      <Check className="w-3.5 h-3.5 text-brand-primary" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(doc.id);
                      setTitle(doc.title);
                      setUrl(doc.url);
                      setCategory(doc.category);
                      setShowForm(true);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Sửa"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDocs(
                        docs.map((d) =>
                          d.id === doc.id ? { ...d, deletedAt: Date.now() } : d
                        )
                      )
                    }
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Xóa vào Thùng rác"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
