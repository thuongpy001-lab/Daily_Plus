import React, { useState } from 'react';
import {
  Music,
  Plus,
  Shuffle,
  ListMusic,
  Copy,
  Check,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  RefreshCw,
  ArrowUpToLine,
  X,
} from 'lucide-react';
import { MusicTrack } from '../../types/hub';

interface MusicVaultModuleProps {
  tracks: MusicTrack[];
  onUpdateTracks: (tracks: MusicTrack[]) => void;
}

function extractYoutubeInfo(url: string): { videoId?: string; playlistId?: string } {
  try {
    const u = new URL(url);
    const playlistId = u.searchParams.get('list') || undefined;
    let videoId = u.searchParams.get('v') || undefined;
    if (!videoId && u.hostname.includes('youtu.be')) {
      videoId = u.pathname.slice(1).split('/')[0] || undefined;
    }
    if (!videoId && u.pathname.includes('/shorts/')) {
      videoId = u.pathname.split('/shorts/')[1]?.split('/')[0] || undefined;
    }
    return { videoId, playlistId };
  } catch {
    return {};
  }
}

export const MusicVaultModule: React.FC<MusicVaultModuleProps> = ({
  tracks,
  onUpdateTracks,
}) => {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'youtube' | 'soundcloud'>('all');
  const [catFilter, setCatFilter] = useState<string>('Tất cả');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importCat, setImportCat] = useState('Nhạc chill');

  // Karaoke Queue (YouTube videoIds, max 50)
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [showQueueModal, setShowQueueModal] = useState(false);

  // Random Spin modal
  const [showSpinModal, setShowSpinModal] = useState(false);
  const [spinCount, setSpinCount] = useState(5);
  const [spunTracks, setSpunTracks] = useState<MusicTrack[]>([]);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeTracks = tracks.filter((t) => !t.deletedAt);
  const categories = ['Tất cả', ...Array.from(new Set(activeTracks.map((t) => t.category || 'Chưa phân loại')))];

  const filteredTracks = activeTracks.filter((t) => {
    if (sourceFilter !== 'all' && t.source !== sourceFilter) return false;
    if (catFilter !== 'Tất cả' && (t.category || 'Chưa phân loại') !== catFilter) return false;
    return true;
  });

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleBulkImport = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existingUrls = new Set(activeTracks.map((t) => t.url.toLowerCase()));
    const newItems: MusicTrack[] = [];

    for (const line of lines) {
      let title = '';
      let rawUrl = line;
      if (line.includes('|')) {
        const parts = line.split('|');
        title = parts[0].trim();
        rawUrl = parts.slice(1).join('|').trim();
      }
      if (!/^https?:\/\//i.test(rawUrl)) {
        rawUrl = 'https://' + rawUrl;
      }
      if (existingUrls.has(rawUrl.toLowerCase())) continue;

      const lower = rawUrl.toLowerCase();
      let source: MusicTrack['source'] = 'other';
      let videoId: string | undefined;
      let playlistId: string | undefined;
      let thumbnail: string | undefined;

      if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
        source = 'youtube';
        const yt = extractYoutubeInfo(rawUrl);
        videoId = yt.videoId;
        playlistId = yt.playlistId;
        if (videoId) {
          thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        }
      } else if (lower.includes('soundcloud.com')) {
        source = 'soundcloud';
      }

      if (!title) {
        if (source === 'soundcloud') {
          const slug = rawUrl.split('/').filter(Boolean).pop() || 'SoundCloud';
          title = decodeURIComponent(slug).replace(/-/g, ' ');
        } else {
          title = videoId ? `YouTube (${videoId})` : 'Bài nhạc';
        }
      }

      existingUrls.add(rawUrl.toLowerCase());
      newItems.push({
        id: 'trk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title,
        url: rawUrl,
        source,
        videoId,
        playlistId,
        thumbnail,
        category: importCat.trim() || 'Chưa phân loại',
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onUpdateTracks([...newItems, ...tracks]);
      setNotice(`Đã thêm ${newItems.length} bài mới`);
      setTimeout(() => setNotice(null), 2500);
    } else {
      setNotice('Không có link mới (hoặc bị trùng).');
      setTimeout(() => setNotice(null), 2500);
    }

    setImportText('');
    setShowImport(false);
  };

  const addToQueue = (track: MusicTrack) => {
    if (!track.videoId) return;
    if (queueIds.includes(track.id)) return;
    if (queueIds.length >= 50) {
      setNotice('Hàng chờ YouTube tối đa 50 bài');
      setTimeout(() => setNotice(null), 2000);
      return;
    }
    setQueueIds((prev) => [...prev, track.id]);
  };

  const queueTracks = queueIds
    .map((id) => activeTracks.find((t) => t.id === id))
    .filter((t): t is MusicTrack => Boolean(t && t.videoId));

  const queueYoutubePlaylistUrl =
    queueTracks.length > 0
      ? `https://www.youtube.com/watch_videos?video_ids=${queueTracks
          .map((t) => t.videoId)
          .join(',')}`
      : '';

  const handleSpinRandom = () => {
    const pool = filteredTracks.filter((t) => t.source === 'youtube' && t.videoId);
    const fallbackPool = pool.length > 0 ? pool : filteredTracks;
    const shuffled = [...fallbackPool].sort(() => Math.random() - 0.5);
    setSpunTracks(shuffled.slice(0, Math.min(spinCount, shuffled.length)));
    setShowSpinModal(true);
  };

  const swapSingleSpin = (index: number) => {
    const usedIds = new Set(spunTracks.map((t) => t.id));
    const candidates = filteredTracks.filter(
      (t) => !usedIds.has(t.id) && (t.source !== 'youtube' || t.videoId)
    );
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    setSpunTracks((prev) => prev.map((item, i) => (i === index ? pick : item)));
  };

  const pushToTop = (id: string) => {
    const target = tracks.find((t) => t.id === id);
    if (!target) return;
    onUpdateTracks([target, ...tracks.filter((t) => t.id !== id)]);
  };

  return (
    <div className="space-y-3.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {(['all', 'youtube', 'soundcloud'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition-all ${
                sourceFilter === src
                  ? 'bg-white text-[#E85627] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {src === 'all' ? 'Tất cả' : src === 'youtube' ? 'YouTube' : 'SoundCloud'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowQueueModal(true)}
            className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <ListMusic className="w-3.5 h-3.5 text-[#F79A2E]" />
            <span>Hàng chờ ({queueTracks.length})</span>
          </button>

          <button
            type="button"
            onClick={handleSpinRandom}
            disabled={filteredTracks.length === 0}
            className="px-2.5 py-1.5 bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Quay</span>
          </button>

          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="px-3 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nạp nhạc</span>
          </button>
        </div>
      </div>

      {/* Category Filter Scroll */}
      {categories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                catFilter === cat
                  ? 'bg-[#E85627] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {notice && (
        <div className="text-xs font-semibold text-[#C94218] bg-[#FFF3EE] border border-[#FAD4C5] rounded-lg px-3 py-2">
          {notice}
        </div>
      )}

      {/* Import Form */}
      {showImport && (
        <form
          onSubmit={handleBulkImport}
          className="bg-white rounded-xl border border-[#FAD4C5] p-3.5 space-y-2.5 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={importCat}
              onChange={(e) => setImportCat(e.target.value)}
              placeholder="Tên mục (VD: Lofi, Karaoke, Remix...)"
              className="flex-1 px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
            />
          </div>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'Mỗi dòng 1 bài:\nTên bài | https://www.youtube.com/watch?v=...\nhoặc dán thẳng link YouTube / SoundCloud'}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#E85627] rounded-lg cursor-pointer"
            >
              Lưu vào Kho
            </button>
          </div>
        </form>
      )}

      {/* Track List */}
      {filteredTracks.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Kho nhạc trống. Bấm "Nạp nhạc" để thêm link YouTube hoặc SoundCloud.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredTracks.map((track) => {
            const inQueue = queueIds.includes(track.id);
            return (
              <div
                key={track.id}
                className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center gap-2.5 shadow-2xs"
              >
                {track.thumbnail ? (
                  <img
                    src={track.thumbnail}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-lg object-cover bg-slate-100 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-12 rounded-lg bg-[#FFF3EE] text-[#E85627] flex items-center justify-center shrink-0">
                    <Music className="w-5 h-5" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <a
                    href={track.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-slate-900 hover:text-[#E85627] line-clamp-1 block"
                  >
                    {track.title}
                  </a>
                  <div className="text-[10px] text-slate-500 truncate mt-0.5">
                    {track.source === 'youtube' ? 'YouTube' : track.source === 'soundcloud' ? 'SoundCloud' : 'Link'} · {track.category}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    {track.videoId && (
                      <button
                        type="button"
                        onClick={() => addToQueue(track)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          inQueue
                            ? 'bg-slate-900 text-[#F79A2E]'
                            : 'bg-[#FFF3EE] text-[#E85627] hover:bg-[#FFE6DB]'
                        }`}
                      >
                        {inQueue ? '✓ Trong hàng chờ' : '+ Karaoke'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => pushToTop(track.id)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Đẩy lên #1"
                    >
                      <ArrowUpToLine className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(track.url, track.id)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Copy link"
                    >
                      {copiedId === track.id ? (
                        <Check className="w-3 h-3 text-[#E85627]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTracks(
                          tracks.map((t) =>
                            t.id === track.id ? { ...t, deletedAt: Date.now() } : t
                          )
                        )
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Xóa vào Thùng rác"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Karaoke Queue Modal */}
      {showQueueModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-xl border border-slate-200 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                🎤 Hàng chờ Karaoke ({queueTracks.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowQueueModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {queueTracks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Hàng chờ trống. Bấm "+ Karaoke" trên từng bài YouTube để thêm.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {queueTracks.map((t, idx) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span className="font-semibold text-slate-800 truncate flex-1">
                      {idx + 1}. {t.title}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setQueueIds((prev) => {
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                        className="p-1 text-slate-500 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queueTracks.length - 1}
                        onClick={() =>
                          setQueueIds((prev) => {
                            const next = [...prev];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            return next;
                          })
                        }
                        className="p-1 text-slate-500 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQueueIds((prev) => prev.filter((id) => id !== t.id))}
                        className="p-1 text-rose-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {queueTracks.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setQueueIds([])}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 rounded-lg cursor-pointer"
                >
                  Xóa hết
                </button>
                <a
                  href={queueYoutubePlaylistUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở YouTube ngay</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Spin Modal */}
      {showSpinModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-xl border border-slate-200 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">🎲 Danh sách ngẫu nhiên</h3>
              <button
                type="button"
                onClick={() => setShowSpinModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">Số bài:</span>
              <input
                type="number"
                min={1}
                max={30}
                value={spinCount}
                onChange={(e) => setSpinCount(Math.max(1, Math.min(30, Number(e.target.value) || 5)))}
                className="w-16 px-2 py-1 text-xs font-bold border border-slate-200 rounded-md"
              />
              <button
                type="button"
                onClick={handleSpinRandom}
                className="px-3 py-1 bg-[#E85627] text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Quay lại
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {spunTracks.map((t, idx) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <a
                    href={t.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-slate-800 hover:text-[#E85627] truncate flex-1"
                  >
                    {idx + 1}. {t.title}
                  </a>
                  <button
                    type="button"
                    onClick={() => swapSingleSpin(idx)}
                    className="p-1 text-slate-500 hover:text-[#E85627] cursor-pointer"
                    title="Đổi bài khác"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {spunTracks.some((t) => t.videoId) && (
              <a
                href={`https://www.youtube.com/watch_videos?video_ids=${spunTracks
                  .filter((t) => t.videoId)
                  .map((t) => t.videoId)
                  .join(',')}`}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở YouTube nghe ngay</span>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
