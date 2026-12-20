// Kiểu tối thiểu cho liquid-gl@3.0.0 (thư viện không kèm khai báo kiểu). Chỉ mô tả phần XNK dùng.
declare module 'liquid-gl' {
  export interface LiquidGlLens {
    /** Nội bộ của thư viện (không có trong tài liệu): cần để chụp lại nền khi dữ liệu đổi. Vì vậy ghim đúng phiên bản. */
    renderer: { captureSnapshot(): Promise<unknown> } | null;
    destroy(): void;
  }

  export interface LiquidGlOptions {
    target: string;
    snapshot?: string;
    resolution?: number;
    refraction?: number;
    bevelDepth?: number;
    bevelWidth?: number;
    frost?: number;
    shadow?: boolean;
    specular?: boolean;
    tint?: string | null;
    on?: { init?: (lens: LiquidGlLens) => void };
  }

  export default function liquidGL(options: LiquidGlOptions): LiquidGlLens | LiquidGlLens[] | undefined;
}
