import { Duel } from '../models/duel';
import { Score } from '../models/score';
import { DuelConflict, DuelQueueEntry, DuelQueueService } from './duel-queue.service';

describe('DuelQueueService', () => {
    const pendingKey = 'kendo-tournament.pending-duels.v1';
    const conflictKey = 'kendo-tournament.duel-conflicts.v1';

    const buildDuel = (id: number = 1): Duel => {
        const duel = new Duel();
        duel.id = id;
        duel.updatedAt = new Date('2026-01-01T10:00:00.000Z');
        duel.competitor1Score = [];
        duel.competitor2Score = [];
        duel.competitor1ScoreTime = [];
        duel.competitor2ScoreTime = [];
        duel.competitor1Fault = false;
        duel.competitor2Fault = false;
        duel.finished = false;
        duel.duration = 180;
        return duel;
    };

    beforeEach(() => {
        localStorage.removeItem(pendingKey);
        localStorage.removeItem(conflictKey);
    });

    afterEach(() => {
        localStorage.removeItem(pendingKey);
        localStorage.removeItem(conflictKey);
    });

    it('persists the latest snapshot and restores it after a reload', () => {
        const service = new DuelQueueService();
        const duel = buildDuel();
        duel.competitor1Score = [Score.MEN];
        const counts: number[] = [];
        service.pendingCount$.subscribe((count: number): void => {
            counts.push(count);
        });

        service.enqueue(duel);

        expect(service.pendingCount()).toBe(1);
        expect(counts).toContain(1);

        const reloaded = new DuelQueueService();
        const entry: DuelQueueEntry = reloaded.pending()[0];
        expect(entry.duelId).toBe(1);
        expect(entry.duel.competitor1Score).toEqual([Score.MEN]);
        expect(entry.baseUpdatedAt).toBe(Date.parse('2026-01-01T10:00:00.000Z'));
    });

    it('coalesces repeated updates of the same duel without moving the base timestamp', () => {
        const service = new DuelQueueService();
        const duel = buildDuel();
        service.enqueue(duel);
        const base: number | undefined = service.pending()[0].baseUpdatedAt;

        duel.competitor1Score = [Score.MEN];
        service.enqueue(duel);
        duel.competitor1Score = [Score.MEN, Score.KOTE];
        service.enqueue(duel);
        service.enqueue(duel, 12345);

        const entries: DuelQueueEntry[] = service.pending();
        expect(entries).toHaveLength(1);
        expect(entries[0].duel.competitor1Score).toEqual([Score.MEN, Score.KOTE]);
        expect(entries[0].baseUpdatedAt).toBe(12345);
        expect(base).toBe(Date.parse('2026-01-01T10:00:00.000Z'));
    });

    it('ignores duels without an id', () => {
        const service = new DuelQueueService();
        service.enqueue(new Duel());
        expect(service.pendingCount()).toBe(0);
    });

    it('removes entries', () => {
        const service = new DuelQueueService();
        service.enqueue(buildDuel());
        service.remove(1);
        service.remove(99);
        expect(service.pendingCount()).toBe(0);
    });

    it('compares the score state while ignoring metadata and timestamp formats', () => {
        const first = buildDuel();
        const second = buildDuel();
        first.startedAt = new Date('2026-01-01T10:01:00.000Z');
        second.startedAt = '2026-01-01T10:01:00.000Z' as unknown as Date;
        second.updatedAt = new Date('2026-02-02T00:00:00.000Z');

        expect(DuelQueueService.sameScoringState(first, second)).toBe(true);

        second.competitor2Score = [Score.TSUKI];
        expect(DuelQueueService.sameScoringState(first, second)).toBe(false);
    });

    it('stores a conflict and removes it from the pending queue', () => {
        const service = new DuelQueueService();
        const local = buildDuel();
        service.enqueue(local);
        const entry: DuelQueueEntry = service.pending()[0];
        const server = buildDuel();
        server.competitor1Score = [Score.DO];

        service.markConflict(entry, server);

        expect(service.pendingCount()).toBe(0);
        const conflicts: DuelConflict[] = service.getConflicts();
        expect(conflicts).toHaveLength(1);
        expect(conflicts[0].duelId).toBe(1);
        expect(conflicts[0].server.competitor1Score).toEqual([Score.DO]);

        const reloaded = new DuelQueueService();
        expect(reloaded.getConflicts()).toHaveLength(1);

        reloaded.removeConflict(1);
        reloaded.removeConflict(99);
        expect(reloaded.getConflicts()).toHaveLength(0);
    });

    it('keeps working when local storage is not available', () => {
        const duel = buildDuel();
        vi.spyOn(console, 'warn').mockReturnValue(undefined);
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('disabled');
        });
        const service = new DuelQueueService();

        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota');
        });
        service.enqueue(duel);

        expect(service.pendingCount()).toBe(1);
        expect(console.warn).toHaveBeenCalled();
    });

    it('parses timestamps from dates, strings and invalid values', () => {
        expect(DuelQueueService.timestamp(new Date('2026-01-01T00:00:00.000Z')))
            .toBe(Date.parse('2026-01-01T00:00:00.000Z'));
        expect(DuelQueueService.timestamp('2026-01-01T00:00:00.000Z'))
            .toBe(Date.parse('2026-01-01T00:00:00.000Z'));
        expect(DuelQueueService.timestamp('not a date')).toBeUndefined();
        expect(DuelQueueService.timestamp(42)).toBeUndefined();
    });
});
