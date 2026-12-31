import { Component, ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { APP_LOGO_URL } from '../constants';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public declare readonly props: Readonly<ErrorBoundaryProps>;
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Đã xảy ra sự cố không mong muốn. Vui lòng tải lại ứng dụng.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          friendly =
            'Hệ thống đồng bộ tạm chạm giới hạn miễn phí trong ngày và sẽ tự động đặt lại vào ngày mai.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly = 'Không đủ quyền truy cập dữ liệu. Vui lòng đăng xuất và đăng nhập lại.';
        }
      }
    } catch {
      // Not a JSON FirestoreErrorInfo
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[var(--canvas-bg)] flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-lg p-6 text-center space-y-4">
          <img
            src={APP_LOGO_URL}
            alt="Hũ Tài Chính"
            className="w-14 h-14 rounded-2xl mx-auto shadow-sm object-cover"
          />
          <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-slate-900">Có lỗi xảy ra</h1>
            <p className="text-xs text-slate-500 leading-relaxed">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            <span>Tải lại ứng dụng</span>
          </button>
        </div>
      </div>
    );
  }
}
