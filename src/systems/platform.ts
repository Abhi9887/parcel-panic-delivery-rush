import type { KV } from './save';

/**
 * Thin adapter around the CrazyGames HTML5 SDK v3 (https://docs.crazygames.com/).
 * Everything degrades to a no-op local fallback when the SDK is absent,
 * blocked, or the game runs on another host.
 */

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

type Env = 'none' | 'local' | 'crazygames';

interface CGSdk {
  init(): Promise<void>;
  environment: string;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(cb: (s: { muteAudio?: boolean }) => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', cb: { adStarted?: () => void; adFinished?: () => void; adError?: (e: unknown) => void }): void;
  };
  data?: KV;
}

function loadScript(url: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = document.createElement('script');
    const timer = window.setTimeout(() => resolve(false), timeoutMs);
    s.src = url;
    s.async = true;
    s.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    s.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    document.head.appendChild(s);
  });
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> {
  return Promise.race([p, new Promise<'timeout'>((r) => window.setTimeout(() => r('timeout'), ms))]);
}

/** Decide whether to try the SDK. On unknown domains it would block for 7 s and then throw, so skip it there. */
function shouldLoadSdk(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has('nosdk')) return false;
  if (q.has('sdk') || q.has('useLocalSdk')) return true;
  const hosts = [location.hostname, document.referrer ? new URL(document.referrer).hostname : ''];
  try {
    const anc = (location as any).ancestorOrigins as DOMStringList | undefined;
    if (anc) for (let i = 0; i < anc.length; i++) hosts.push(new URL(anc[i]).hostname);
  } catch {
    /* ignore */
  }
  return hosts.some((h) => /(^|\.)crazygames\./.test(h) || h === 'localhost' || h === '127.0.0.1');
}

function safeLocalStorage(): KV {
  const mem = new Map<string, string>();
  return {
    getItem: (k) => {
      try {
        return window.localStorage.getItem(k);
      } catch {
        return mem.get(k) ?? null;
      }
    },
    setItem: (k, v) => {
      try {
        window.localStorage.setItem(k, v);
      } catch {
        mem.set(k, v);
      }
    },
  };
}

export class Platform {
  env: Env = 'none';
  private sdk: CGSdk | null = null;
  private inGameplay = false;
  private settingsListeners: ((muted: boolean) => void)[] = [];
  muted = false;
  /** hooks the game installs so an ad pauses gameplay and audio */
  onAdStart: () => void = () => {};
  onAdEnd: () => void = () => {};

  async init(): Promise<void> {
    if (!shouldLoadSdk()) return;
    const ok = await loadScript(SDK_URL, 6000);
    const sdk = (window as any).CrazyGames?.SDK as CGSdk | undefined;
    if (!ok || !sdk) return;
    try {
      const r = await withTimeout(sdk.init(), 9000);
      if (r === 'timeout') return;
    } catch {
      return;
    }
    if (sdk.environment !== 'crazygames' && sdk.environment !== 'local') return;
    this.sdk = sdk;
    this.env = sdk.environment as Env;
    this.muted = !!sdk.game.settings?.muteAudio;
    this.call(() =>
      sdk.game.addSettingsChangeListener?.((s) => {
        this.muted = !!s.muteAudio;
        this.settingsListeners.forEach((l) => l(this.muted));
      }),
    );
  }

  private call(fn: () => void): void {
    if (!this.sdk) return;
    try {
      fn();
    } catch (e) {
      console.warn('[platform]', e);
    }
  }

  onMuteChange(cb: (muted: boolean) => void): void {
    this.settingsListeners.push(cb);
  }

  loadingStart(): void {
    this.call(() => this.sdk!.game.loadingStart());
  }
  loadingStop(): void {
    this.call(() => this.sdk!.game.loadingStop());
  }
  /** Idempotent: safe to call from every resume path. */
  gameplayStart(): void {
    if (this.inGameplay) return;
    this.inGameplay = true;
    this.call(() => this.sdk!.game.gameplayStart());
  }
  gameplayStop(): void {
    if (!this.inGameplay) return;
    this.inGameplay = false;
    this.call(() => this.sdk!.game.gameplayStop());
  }
  happytime(): void {
    this.call(() => this.sdk!.game.happytime());
  }

  /**
   * Midgame ad at a natural break. Resolves when the game may continue.
   * Without the SDK (or in Basic Launch where ads are disabled) it resolves immediately.
   */
  midgameAd(): Promise<void> {
    const sdk = this.sdk;
    if (!sdk) return Promise.resolve();
    return new Promise((resolve) => {
      let started = false;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (started) this.onAdEnd();
        resolve();
      };
      // safety net: never leave the player stuck if the SDK never answers
      window.setTimeout(() => {
        if (!started) finish();
      }, 8000);
      try {
        sdk.ad.requestAd('midgame', {
          adStarted: () => {
            started = true;
            this.onAdStart();
          },
          adFinished: finish,
          adError: finish,
        });
      } catch {
        finish();
      }
    });
  }

  /** Progress storage: CrazyGames data module when available (synced to the account), else localStorage. */
  storage(): KV {
    const local = safeLocalStorage();
    const data = this.env === 'crazygames' ? this.sdk?.data : undefined;
    if (!data) return local;
    return {
      getItem: (k) => {
        try {
          return data.getItem(k) ?? local.getItem(k);
        } catch {
          return local.getItem(k);
        }
      },
      setItem: (k, v) => {
        local.setItem(k, v);
        try {
          data.setItem(k, v);
        } catch (e) {
          console.warn('[platform] data module', e);
        }
      },
    };
  }
}
