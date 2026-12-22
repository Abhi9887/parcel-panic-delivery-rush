import { AudioSystem } from './systems/audio';
import { Platform } from './systems/platform';
import { defaultSave, loadSave, writeSave, type KV, type SaveData } from './systems/save';

/** Game-wide singletons shared by the scenes. */
class Services {
  platform = new Platform();
  audio = new AudioSystem();
  save: SaveData = defaultSave();
  private kv: KV | null = null;

  async init(): Promise<void> {
    await this.platform.init();
    this.kv = this.platform.storage();
    this.save = loadSave(this.kv);
    this.applyAudioSettings();
    this.platform.onMuteChange(() => this.applyAudioSettings());
    this.platform.onAdStart = () => this.audio.hold('ad');
    this.platform.onAdEnd = () => this.audio.release('ad');
  }

  persist(): void {
    if (this.kv) writeSave(this.kv, this.save);
  }

  applyAudioSettings(): void {
    this.audio.soundOn = this.save.settings.sound;
    this.audio.musicOn = this.save.settings.music;
    this.audio.platformMuted = this.platform.muted;
    this.audio.apply();
  }
}

export const services = new Services();
