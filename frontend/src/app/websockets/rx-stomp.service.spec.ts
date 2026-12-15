import { RxStomp, RxStompState } from '@stomp/rx-stomp';
import { RxStompService, WebSocketConnectionStatus } from './rx-stomp.service';

describe('RxStompService', () => {
    it('provides an inactive RxStomp client', () => {
        const client = new RxStompService();
        expect(client).toEqual(expect.any(RxStomp));
        expect(client.active).toBe(false);
    });

    it('maps the STOMP lifecycle to UI connection states', () => {
        const client = new RxStompService();
        const statuses: WebSocketConnectionStatus[] = [];
        client.connectionStatus$.subscribe((status: WebSocketConnectionStatus): void => {
            statuses.push(status);
        });

        client.connectionState$.next(RxStompState.CONNECTING);
        client.connectionState$.next(RxStompState.OPEN);
        client.connectionState$.next(RxStompState.CLOSED);

        expect(statuses).toEqual(['disconnected', 'connecting', 'connected', 'disconnected']);
    });

    it('emits reconnected only after a previous successful connection', () => {
        const client = new RxStompService();
        let reconnections: number = 0;
        client.reconnected$.subscribe((): void => {
            reconnections++;
        });

        client.connectionState$.next(RxStompState.CONNECTING);
        client.connectionState$.next(RxStompState.OPEN);
        expect(reconnections).toBe(0);

        client.connectionState$.next(RxStompState.CLOSED);
        client.connectionState$.next(RxStompState.CONNECTING);
        client.connectionState$.next(RxStompState.OPEN);
        expect(reconnections).toBe(1);

        // Duplicate OPEN frames must not trigger another resynchronisation.
        client.connectionState$.next(RxStompState.OPEN);
        expect(reconnections).toBe(1);
    });

    it('stops the reconnection loop only once when the session expires', () => {
        const client = new RxStompService();
        const deactivate = vi.spyOn(client, 'deactivate').mockResolvedValue();
        let expirations: number = 0;
        client.sessionExpired$.subscribe((): void => {
            expirations++;
        });

        client.stopForExpiredSession();
        client.stopForExpiredSession();

        expect(expirations).toBe(1);
        expect(deactivate).toHaveBeenCalledTimes(1);
    });
});
