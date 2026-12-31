import { useCallback, useEffect, useRef, useState } from 'react';
import { parseVietnameseSpokenNumber } from '../utils/voiceNumberParser';

interface UseVoiceMoneyInputOptions {
  onAmount: (amount: number, transcript: string) => void;
  exampleHint?: string;
}

export interface VoiceMoneyController {
  isListening: boolean;
  transcript: string | null;
  error: string | null;
  toggle: () => void;
  stop: () => void;
  clearFeedback: () => void;
}

export function useVoiceMoneyInput({
  onAmount,
  exampleHint = '4 triệu',
}: UseVoiceMoneyInputOptions): VoiceMoneyController {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const onAmountRef = useRef(onAmount);
  onAmountRef.current = onAmount;

  const stop = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore stop errors when already idle
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const clearFeedback = useCallback(() => {
    setTranscript(null);
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      if (rec) {
        try {
          rec.abort?.();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const toggle = useCallback(() => {
    setError(null);

    if (isListening && recognitionRef.current) {
      stop();
      return;
    }

    const SpeechRecognitionAPI =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionAPI) {
      setError('Trình duyệt chưa hỗ trợ giọng nói. Hãy dùng Chrome, Safari hoặc Edge.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      setTranscript(null);
      setIsListening(true);
      recognitionRef.current = recognition;

      let resolved = false;

      recognition.onresult = (event: any) => {
        if (!event.results || event.results.length === 0) return;

        let interimText = '';
        let finalResult: any = null;

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            finalResult = result;
          } else {
            interimText += result[0]?.transcript || '';
          }
        }

        if (!finalResult && interimText) {
          setTranscript(interimText.trim());
          return;
        }

        if (finalResult && !resolved) {
          resolved = true;
          const primaryText = (finalResult[0]?.transcript || '').trim();
          let finalText = primaryText;
          let parsedAmount = parseVietnameseSpokenNumber(primaryText);

          if (!parsedAmount && finalResult.length > 1) {
            for (let j = 1; j < finalResult.length; j++) {
              const altText = (finalResult[j]?.transcript || '').trim();
              const altParsed = parseVietnameseSpokenNumber(altText);
              if (altParsed) {
                parsedAmount = altParsed;
                finalText = altText;
                break;
              }
            }
          }

          setTranscript(finalText);
          if (parsedAmount && parsedAmount > 0) {
            setError(null);
            onAmountRef.current(parsedAmount, finalText);
          } else {
            setError(`Chưa hiểu "${finalText}". Thử nói "${exampleHint}".`);
          }
        }
      };

      recognition.onerror = (event: any) => {
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError('Chưa cấp quyền Micro. Vui lòng bật quyền Micro trên trình duyệt.');
        } else if (code === 'no-speech') {
          setError('Không nghe thấy giọng nói. Hãy bấm Micro và nói lại.');
        } else if (code !== 'aborted') {
          setError('Không nhận diện được lúc này. Vui lòng thử lại.');
        }
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.start();
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
      setError('Không thể khởi động Micro. Vui lòng kiểm tra thiết bị.');
    }
  }, [exampleHint, isListening, stop]);

  return {
    isListening,
    transcript,
    error,
    toggle,
    stop,
    clearFeedback,
  };
}
