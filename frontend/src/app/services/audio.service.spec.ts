import {AudioService} from './audio.service';

describe('AudioService', () => {
  let service: AudioService;
  let audio: HTMLAudioElement;

  beforeEach(() => {
    service = new AudioService();
    audio = {
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      load: vi.fn(),
      muted: false,
      loop: false
    } as unknown as HTMLAudioElement;
  });

  it('plays and stops the alarm', () => {
    vi.spyOn(service, 'getAlarm').mockReturnValue(audio);
    service.playAlarm();
    expect(audio.play).toHaveBeenCalled();
    service.stopAlarm();
    expect(audio.pause).toHaveBeenCalled();
    expect(audio.load).toHaveBeenCalled();
  });

  it('plays and stops the whistle', () => {
    vi.spyOn(service, 'getWhistle').mockReturnValue(audio);
    service.playWhistle();
    expect(audio.play).toHaveBeenCalled();
    service.stopWhistle();
    expect(audio.pause).toHaveBeenCalled();
  });

  it('stops a timed alarm and clears its timer', () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(service, 'getAlarm').mockReturnValue(audio);
      service.playAlarmByTime(2);
      vi.advanceTimersByTime(1001);
      expect(audio.pause).toHaveBeenCalled();
      service.ngOnDestroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
