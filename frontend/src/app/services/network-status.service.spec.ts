import {NetworkStatusService} from './network-status.service';

describe('NetworkStatusService', () => {
  let service: NetworkStatusService | undefined;
  let online: boolean;

  const setNavigatorOnline = (value: boolean): void => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: (): boolean => value
    });
  };

  beforeEach(() => {
    online = true;
    setNavigatorOnline(online);
  });

  afterEach(() => {
    service?.destroy();
    service = undefined;
    delete (window.navigator as unknown as Record<string, unknown>)['onLine'];
  });

  it('emits the browser online state and follows connectivity events', () => {
    service = new NetworkStatusService();
    const states: boolean[] = [];
    service.online$.subscribe((value: boolean): void => {
      states.push(value);
    });

    online = false;
    setNavigatorOnline(false);
    window.dispatchEvent(new Event('offline'));
    online = true;
    setNavigatorOnline(true);
    window.dispatchEvent(new Event('online'));

    expect(states).toEqual([true, false, true]);
  });

  it('reports the current state through isOnline', () => {
    service = new NetworkStatusService();
    expect(service.isOnline()).toBeTrue();

    online = false;
    setNavigatorOnline(false);
    expect(service.isOnline()).toBeFalse();
  });

  it('stops listening after destroy', () => {
    service = new NetworkStatusService();
    const states: boolean[] = [];
    service.online$.subscribe((value: boolean): void => {
      states.push(value);
    });

    service.destroy();
    window.dispatchEvent(new Event('offline'));

    expect(states).toEqual([true]);
  });
});
