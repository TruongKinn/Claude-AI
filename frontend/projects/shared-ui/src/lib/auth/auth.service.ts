import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, isDevMode, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AUTH_CONFIG, AuthConfig } from './auth.config';
import { codeChallengeS256, generateCodeVerifier } from './pkce';

interface DiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  end_session_endpoint?: string;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
}

interface Session {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number;
}

interface PendingLogin {
  state: string;
  verifier: string;
  returnUrl: string;
}

const PENDING_KEY = 'xnk.auth.pending';
/** Làm mới token trước khi hết hạn 30 giây. */
const REFRESH_SKEW_MS = 30_000;
const FORM_HEADERS = new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' });

/** Dựng URL authorize (Authorization Code + PKCE, S256). */
export function buildAuthorizationUrl(
  authorizationEndpoint: string,
  config: AuthConfig,
  state: string,
  codeChallenge: string,
): string {
  let params = new HttpParams()
    .set('response_type', 'code')
    .set('client_id', config.clientId)
    .set('redirect_uri', config.redirectUri)
    .set('scope', config.scope)
    .set('state', state)
    .set('code_challenge', codeChallenge)
    .set('code_challenge_method', 'S256');
  if (config.uiLocales) {
    params = params.set('ui_locales', config.uiLocales);
  }
  return `${authorizationEndpoint}?${params.toString()}`;
}

/**
 * Đăng nhập OIDC Authorization Code với PKCE theo realm (xnk-internal hoặc xnk-partner).
 * Bản production: token chỉ giữ trong bộ nhớ, tải lại trang thì đi qua Keycloak lại.
 * Chế độ phát triển (ng serve): phiên giữ thêm trong sessionStorage để F5 không mất đăng nhập khi Keycloak
 * chạy qua HTTP và cookie SSO không bền.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly config = inject(AUTH_CONFIG);
  private readonly http = inject(HttpClient);
  private readonly doc = inject(DOCUMENT);

  private readonly session = signal<Session | null>(this.restoreDevSession());
  private discovery: Promise<DiscoveryDocument> | null = null;
  private refreshing: Promise<string | null> | null = null;

  readonly isAuthenticated = computed(() => this.session() !== null);

  /** Chuyển sang trang đăng nhập Keycloak. */
  async login(returnUrl: string = this.currentPath()): Promise<void> {
    const discovery = await this.loadDiscovery();
    const verifier = generateCodeVerifier();
    const state = generateCodeVerifier(43);
    const pending: PendingLogin = { state, verifier, returnUrl };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    const challenge = await codeChallengeS256(verifier);
    this.doc.location.assign(buildAuthorizationUrl(discovery.authorization_endpoint, this.config, state, challenge));
  }

  /**
   * Xử lý callback. Trả về đường dẫn cần quay lại, hoặc null nếu URL không phải callback.
   * Ném lỗi khi state không khớp (chống CSRF) hoặc đổi mã thất bại.
   */
  async completeLogin(currentUrl: string = this.doc.location.href): Promise<string | null> {
    const url = new URL(currentUrl);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) {
      return null;
    }
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    const pending = raw ? (JSON.parse(raw) as PendingLogin) : null;
    if (!pending || pending.state !== state) {
      throw new Error('STATE_MISMATCH');
    }
    const discovery = await this.loadDiscovery();
    const body = new HttpParams()
      .set('grant_type', 'authorization_code')
      .set('client_id', this.config.clientId)
      .set('code', code)
      .set('redirect_uri', this.config.redirectUri)
      .set('code_verifier', pending.verifier);
    const token = await firstValueFrom(
      this.http.post<TokenResponse>(discovery.token_endpoint, body.toString(), { headers: FORM_HEADERS }),
    );
    this.setSession(token);
    return pending.returnUrl;
  }

  /** Access token còn hiệu lực (tự làm mới nếu sắp hết hạn), hoặc null nếu chưa đăng nhập. */
  async getAccessToken(): Promise<string | null> {
    const current = this.session();
    if (!current) {
      return null;
    }
    if (current.expiresAt - REFRESH_SKEW_MS > Date.now()) {
      return current.accessToken;
    }
    if (!current.refreshToken) {
      this.setSessionState(null);
      return null;
    }
    this.refreshing ??= this.refresh().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  /** Xóa phiên cục bộ (ví dụ sau 401). */
  expireSession(): void {
    this.setSessionState(null);
  }

  /** Đăng xuất cục bộ và tại Keycloak (end_session_endpoint). */
  async logout(): Promise<void> {
    const idToken = this.session()?.idToken;
    this.setSessionState(null);
    let discovery: DiscoveryDocument;
    try {
      discovery = await this.loadDiscovery();
    } catch {
      return;
    }
    if (!discovery.end_session_endpoint) {
      return;
    }
    let params = new HttpParams()
      .set('client_id', this.config.clientId)
      .set('post_logout_redirect_uri', this.config.postLogoutRedirectUri);
    if (idToken) {
      params = params.set('id_token_hint', idToken);
    }
    this.doc.location.assign(`${discovery.end_session_endpoint}?${params.toString()}`);
  }

  private async refresh(): Promise<string | null> {
    const current = this.session();
    if (!current?.refreshToken) {
      return null;
    }
    try {
      const discovery = await this.loadDiscovery();
      const body = new HttpParams()
        .set('grant_type', 'refresh_token')
        .set('client_id', this.config.clientId)
        .set('refresh_token', current.refreshToken);
      const token = await firstValueFrom(
        this.http.post<TokenResponse>(discovery.token_endpoint, body.toString(), { headers: FORM_HEADERS }),
      );
      this.setSession(token);
      return token.access_token;
    } catch {
      this.setSessionState(null);
      return null;
    }
  }

  private setSession(token: TokenResponse): void {
    this.setSessionState({
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      idToken: token.id_token,
      expiresAt: Date.now() + token.expires_in * 1000,
    });
  }

  /** Khóa nháp đơn của fe-noibo (assistant.logic.ORDER_DRAFT_STORAGE_KEY); lặp lại vì shared-ui không import ngược từ ứng dụng. */
  private static readonly ORDER_DRAFT_KEY = 'xnk.order.draft';

  private setSessionState(value: Session | null): void {
    this.session.set(value);
    if (!value) {
      try {
        sessionStorage.removeItem(AuthService.ORDER_DRAFT_KEY); // nháp đơn không được sống sót qua đăng xuất/hết phiên
      } catch {
        // sessionStorage không dùng được: không có gì để xóa.
      }
    }
    if (!isDevMode()) {
      return;
    }
    try {
      if (value) {
        sessionStorage.setItem(this.devSessionKey(), JSON.stringify(value));
      } else {
        sessionStorage.removeItem(this.devSessionKey());
      }
    } catch {
      // sessionStorage không dùng được: giữ phiên trong bộ nhớ.
    }
  }

  private restoreDevSession(): Session | null {
    if (!isDevMode()) {
      return null;
    }
    try {
      const raw = sessionStorage.getItem(this.devSessionKey());
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  }

  private devSessionKey(): string {
    return `xnk.dev-session.${this.config.clientId}`;
  }

  private loadDiscovery(): Promise<DiscoveryDocument> {
    this.discovery ??= firstValueFrom(
      this.http.get<DiscoveryDocument>(`${this.config.issuer}/.well-known/openid-configuration`),
    ).catch((err: unknown) => {
      this.discovery = null;
      throw err;
    });
    return this.discovery;
  }

  private currentPath(): string {
    const loc = this.doc.defaultView?.location;
    return loc ? `${loc.pathname}${loc.search}` : '/';
  }
}
