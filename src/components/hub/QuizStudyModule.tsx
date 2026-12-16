import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Copy,
  Check,
  Trash2,
  RotateCcw,
  Layers,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  AlertTriangle,
} from 'lucide-react';
import { QuizDeck, QuizQuestion } from '../../types/hub';

interface QuizStudyModuleProps {
  decks: QuizDeck[];
  onUpdateDecks: (decks: QuizDeck[]) => void;
}

const MCQ_PROMPT =
  'Hãy tạo bộ câu hỏi trắc nghiệm từ tài liệu đính kèm theo đúng định dạng mỗi câu 1 dòng (6 cột cách nhau bằng dấu |):\nCâu hỏi | Đáp án A | Đáp án B | Đáp án C | Đáp án D | A';

const FLASHCARD_PROMPT =
  'Hãy tạo thẻ Flashcard từ tài liệu đính kèm theo đúng định dạng mỗi thẻ 1 dòng (2 cột cách nhau bằng dấu |):\nMặt trước (Khái niệm / Câu hỏi) | Mặt sau (Giải thích / Đáp án)';

export const QuizStudyModule: React.FC<QuizStudyModuleProps> = ({
  decks,
  onUpdateDecks,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckSubject, setDeckSubject] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState<'mcq' | 'fc' | null>(null);

  // Study Session state
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [studyMode, setStudyMode] = useState<'mcq' | 'flashcard'>('mcq');
  const [wrongOnlyMode, setWrongOnlyMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const activeDecks = decks.filter((d) => !d.deletedAt);
  const activeDeck = activeDecks.find((d) => d.id === activeDeckId) || null;

  const copyPrompt = (kind: 'mcq' | 'fc') => {
    navigator.clipboard.writeText(kind === 'mcq' ? MCQ_PROMPT : FLASHCARD_PROMPT);
    setCopiedPrompt(kind);
    setTimeout(() => setCopiedPrompt(null), 1800);
  };

  const parseBulkCards = (raw: string): QuizQuestion[] => {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const cards: QuizQuestion[] = [];

    for (const line of lines) {
      const sep = line.includes('|') ? '|' : line.includes('\t') ? '\t' : ',';
      const cols = line.split(sep).map((c) => c.trim());
      if (cols.length >= 6) {
        const letter = (cols[5] || 'A').toUpperCase();
        const correctIndex = Math.max(0, ['A', 'B', 'C', 'D'].indexOf(letter[0]));
        cards.push({
          id: 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          kind: 'mcq',
          question: cols[0],
          options: [cols[1], cols[2], cols[3], cols[4]],
          correctIndex,
          wrongCount: 0,
        });
      } else if (cols.length >= 2) {
        cards.push({
          id: 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          kind: 'flashcard',
          question: cols[0],
          answer: cols.slice(1).join(' '),
          wrongCount: 0,
        });
      }
    }
    return cards;
  };

  const handleCreateDeck = (e: React.FormEvent) => {
    e.preventDefault();
    const cards = parseBulkCards(bulkText);
    if (cards.length === 0) return;

    const now = new Date().toISOString();
    const newDeck: QuizDeck = {
      id: 'deck_' + Date.now(),
      title: deckTitle.trim() || `Bộ đề (${cards.length} câu)`,
      subject: deckSubject.trim() || 'Chung',
      cards,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateDecks([newDeck, ...decks]);
    setDeckTitle('');
    setDeckSubject('');
    setBulkText('');
    setShowCreate(false);
  };

  const startStudy = (deck: QuizDeck, mode: 'mcq' | 'flashcard', wrongOnly = false) => {
    setActiveDeckId(deck.id);
    setStudyMode(mode);
    setWrongOnlyMode(wrongOnly);
    setCardIndex(0);
    setSelectedOpt(null);
    setFlipped(false);
    setScore({ right: 0, total: 0 });
  };

  // Active study view
  if (activeDeck) {
    const cardsPool = activeDeck.cards.filter((c) => {
      if (studyMode === 'mcq' && c.kind !== 'mcq') return false;
      if (wrongOnlyMode && c.wrongCount <= 0) return false;
      return true;
    });

    const currentCard = cardsPool[cardIndex];

    const handleAnswerMcq = (optIdx: number) => {
      if (selectedOpt !== null || !currentCard) return;
      setSelectedOpt(optIdx);
      const isRight = optIdx === currentCard.correctIndex;
      setScore((s) => ({ right: s.right + (isRight ? 1 : 0), total: s.total + 1 }));

      if (!isRight) {
        onUpdateDecks(
          decks.map((d) =>
            d.id === activeDeck.id
              ? {
                  ...d,
                  cards: d.cards.map((c) =>
                    c.id === currentCard.id ? { ...c, wrongCount: c.wrongCount + 1 } : c
                  ),
                }
              : d
          )
        );
      }
    };

    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 p-3">
          <button
            type="button"
            onClick={() => setActiveDeckId(null)}
            className="text-xs font-bold text-[#E85627] flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Về danh sách</span>
          </button>

          <div className="text-xs font-bold text-slate-900 truncate max-w-[180px]">
            {activeDeck.title}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => startStudy(activeDeck, 'mcq', wrongOnlyMode)}
              className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                studyMode === 'mcq' ? 'bg-white text-[#E85627]' : 'text-slate-600'
              }`}
            >
              Trắc nghiệm
            </button>
            <button
              type="button"
              onClick={() => startStudy(activeDeck, 'flashcard', wrongOnlyMode)}
              className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                studyMode === 'flashcard' ? 'bg-white text-[#E85627]' : 'text-slate-600'
              }`}
            >
              Flashcard
            </button>
          </div>
        </div>

        {cardsPool.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
            <p className="text-xs text-slate-500">
              {studyMode === 'mcq'
                ? 'Bộ đề này chỉ chứa thẻ Flashcard (2 cột). Hãy chuyển sang chế độ Flashcard.'
                : 'Không có câu nào trong phạm vi đang chọn.'}
            </p>
          </div>
        ) : studyMode === 'mcq' && currentCard ? (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>
                Câu {cardIndex + 1}/{cardsPool.length}
                {currentCard.wrongCount > 0 && ` · Từng sai ${currentCard.wrongCount} lần`}
              </span>
              <span>Đúng: {score.right}/{score.total}</span>
            </div>

            <div className="text-sm font-bold text-slate-900 leading-relaxed">
              {currentCard.question}
            </div>

            <div className="space-y-2">
              {(currentCard.options || []).map((opt, idx) => {
                const chosen = selectedOpt === idx;
                const isCorrect = idx === currentCard.correctIndex;
                let cls = 'bg-slate-50 border-slate-200 text-slate-800 hover:border-[#E85627]';
                if (selectedOpt !== null) {
                  if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900';
                  else if (chosen) cls = 'bg-rose-50 border-rose-400 text-rose-900';
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAnswerMcq(idx)}
                    className={`w-full text-left p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${cls}`}
                  >
                    <span>
                      <strong>{['A', 'B', 'C', 'D'][idx]}.</strong> {opt}
                    </span>
                    {selectedOpt !== null && isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    {selectedOpt !== null && chosen && !isCorrect && (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardIndex((i) => i - 1);
                  setSelectedOpt(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Trước
              </button>
              <button
                type="button"
                onClick={() => {
                  setCardIndex((i) => (i + 1 < cardsPool.length ? i + 1 : 0));
                  setSelectedOpt(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#E85627] text-white text-xs font-bold cursor-pointer"
              >
                {cardIndex + 1 < cardsPool.length ? 'Câu tiếp' : 'Làm lại'}
              </button>
            </div>
          </div>
        ) : currentCard ? (
          /* Flashcard Mode */
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="font-mono">
                Thẻ {cardIndex + 1}/{cardsPool.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIndex(Math.floor(Math.random() * cardsPool.length));
                }}
                className="text-[#E85627] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" /> Ngẫu nhiên
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className={`w-full min-h-[190px] rounded-2xl border p-6 flex flex-col items-center justify-center text-center shadow-xs transition-all cursor-pointer ${
                flipped
                  ? 'bg-slate-900 text-white border-[#F79A2E]/40'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <span className="text-[10px] uppercase font-mono tracking-wider mb-2 opacity-60">
                {flipped ? 'Mặt sau · Đáp án' : 'Mặt trước · Bấm để lật'}
              </span>
              <p className="text-sm sm:text-base font-bold leading-relaxed">
                {flipped
                  ? currentCard.kind === 'mcq'
                    ? `${['A', 'B', 'C', 'D'][currentCard.correctIndex || 0]}. ${
                        currentCard.options?.[currentCard.correctIndex || 0] || ''
                      }`
                    : currentCard.answer
                  : currentCard.question}
              </p>
            </button>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIndex((i) => (i - 1 + cardsPool.length) % cardsPool.length);
                }}
                className="flex-1 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Trước
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIndex((i) => (i + 1) % cardsPool.length);
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                Tiếp <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800">Ôn thi & Flashcard</h2>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-3 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nạp bộ đề</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateDeck}
          className="bg-white rounded-xl border border-[#FAD4C5] p-3.5 space-y-2.5 shadow-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyPrompt('mcq')}
              className="px-2.5 py-1 bg-[#FFF3EE] text-[#E85627] rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {copiedPrompt === 'mcq' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>Copy Prompt Trắc nghiệm</span>
            </button>
            <button
              type="button"
              onClick={() => copyPrompt('fc')}
              className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {copiedPrompt === 'fc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>Copy Prompt Flashcard</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={deckTitle}
              onChange={(e) => setDeckTitle(e.target.value)}
              placeholder="Tên bộ đề (VD: Chương 1)"
              className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
            />
            <input
              type="text"
              value={deckSubject}
              onChange={(e) => setDeckSubject(e.target.value)}
              placeholder="Môn học (VD: Triết học)"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
            />
          </div>

          <textarea
            rows={5}
            required
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={
              'Dán nội dung mỗi câu 1 dòng:\n• Trắc nghiệm (6 cột): Câu hỏi | A | B | C | D | A\n• Flashcard (2 cột): Mặt trước | Mặt sau'
            }
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#E85627] rounded-lg cursor-pointer"
            >
              Lưu bộ đề
            </button>
          </div>
        </form>
      )}

      {activeDecks.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Chưa có bộ đề ôn thi nào. Bấm "Nạp bộ đề" để dán câu hỏi trắc nghiệm hoặc flashcard.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeDecks.map((deck) => {
            const wrongCountTotal = deck.cards.filter((c) => c.wrongCount > 0).length;
            const hasMcq = deck.cards.some((c) => c.kind === 'mcq');
            return (
              <div
                key={deck.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#E85627] shrink-0" />
                      <span className="truncate">{deck.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {deck.subject} · {deck.cards.length} thẻ
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDecks(
                        decks.map((d) =>
                          d.id === deck.id ? { ...d, deletedAt: Date.now() } : d
                        )
                      )
                    }
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Chuyển vào Thùng rác"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {hasMcq && (
                    <button
                      type="button"
                      onClick={() => startStudy(deck, 'mcq', false)}
                      className="px-2.5 py-1.5 bg-[#E85627] text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Trắc nghiệm
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startStudy(deck, 'flashcard', false)}
                    className="px-2.5 py-1.5 bg-[#FFF3EE] text-[#C94218] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" /> Flashcard
                  </button>
                  {wrongCountTotal > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => startStudy(deck, 'mcq', true)}
                        className="px-2.5 py-1.5 bg-rose-50 text-rose-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <AlertTriangle className="w-3 h-3" /> Ôn câu sai ({wrongCountTotal})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDecks(
                            decks.map((d) =>
                              d.id === deck.id
                                ? { ...d, cards: d.cards.map((c) => ({ ...c, wrongCount: 0 })) }
                                : d
                            )
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title="Xóa thống kê sai"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
