import { DrawPipe } from './draw.pipe';
import { Duel } from '../../models/duel';
import { Score } from '../../models/score';

describe('DrawPipe', () => {
    let pipe: DrawPipe;

    beforeEach(() => {
        pipe = new DrawPipe();
    });

    it('returns true when a finished duel has the same number of points on both sides', () => {
        const duel = new Duel();
        duel.finished = true;
        duel.competitor1Score = [Score.MEN, Score.EMPTY];
        duel.competitor2Score = [Score.KOTE, Score.EMPTY];

        expect(pipe.transform(duel)).toBe(true);
    });

    it('returns false when the duel is not finished', () => {
        const duel = new Duel();
        duel.finished = false;
        duel.competitor1Score = [Score.MEN];
        duel.competitor2Score = [Score.MEN];

        expect(pipe.transform(duel)).toBe(false);
    });

    it('returns false when both sides have a different number of points', () => {
        const duel = new Duel();
        duel.finished = true;
        duel.competitor1Score = [Score.MEN, Score.MEN];
        duel.competitor2Score = [Score.MEN];

        expect(pipe.transform(duel)).toBe(false);
    });

    it('ignores empty and undefined scores when counting points', () => {
        expect(pipe.countPoints([Score.MEN, Score.EMPTY, undefined as unknown as Score, Score.KOTE])).toBe(2);
    });
});
