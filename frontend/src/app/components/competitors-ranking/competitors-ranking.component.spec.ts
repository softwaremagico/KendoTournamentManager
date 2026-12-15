import type { Mock, MockedObject } from "vitest";
import { of } from 'rxjs';
import { Club } from '../../models/club';
import { Participant } from '../../models/participant';
import { ScoreOfCompetitor } from '../../models/score-of-competitor';
import { Tournament } from '../../models/tournament';
import { RankingService } from '../../services/ranking.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { CompetitorsRankingComponent } from './competitors-ranking.component';

describe('CompetitorsRankingComponent', () => {
    let component: CompetitorsRankingComponent;
    let rankingServiceSpy: MockedObject<RankingService>;
    let rbacServiceSpy: MockedObject<RbacService>;

    beforeEach(() => {
        rankingServiceSpy = {
            getCompetitorsScoreRankingByClub: vi.fn().mockName("RankingService.getCompetitorsScoreRankingByClub"),
            getCompetitorsScoreRankingByTournament: vi.fn().mockName("RankingService.getCompetitorsScoreRankingByTournament"),
            getCompetitorsGlobalScoreRanking: vi.fn().mockName("RankingService.getCompetitorsGlobalScoreRanking"),
            getCompetitorsScoreRankingByClubAsPdf: vi.fn().mockName("RankingService.getCompetitorsScoreRankingByClubAsPdf"),
            getCompetitorsScoreRankingByTournamentAsPdf: vi.fn().mockName("RankingService.getCompetitorsScoreRankingByTournamentAsPdf"),
            getCompetitorsGlobalScoreRankingAsPdf: vi.fn().mockName("RankingService.getCompetitorsGlobalScoreRankingAsPdf")
        } as unknown as MockedObject<RankingService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;

        component = new CompetitorsRankingComponent(rankingServiceSpy, {} as any, rbacServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load ranking by club when club has id', () => {
        const scores = [{ sortingIndex: 0 }] as unknown as ScoreOfCompetitor[];
        component.club = { id: 7, name: 'Club A' } as Club;
        rankingServiceSpy.getCompetitorsScoreRankingByClub.mockReturnValue(of(scores));

        component.getRanking();

        expect(rankingServiceSpy.getCompetitorsScoreRankingByClub).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsScoreRankingByClub).toHaveBeenCalledWith(7);
        expect(component.competitorsScore).toBe(scores);
    });

    it('should load ranking by tournament when tournament has id and no club', () => {
        const scores = [{ sortingIndex: 1 }] as unknown as ScoreOfCompetitor[];
        component.club = undefined;
        component.tournament = { id: 9, name: 'Tournament' } as Tournament;
        rankingServiceSpy.getCompetitorsScoreRankingByTournament.mockReturnValue(of(scores));

        component.getRanking();

        expect(rankingServiceSpy.getCompetitorsScoreRankingByTournament).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsScoreRankingByTournament).toHaveBeenCalledWith(9);
        expect(component.competitorsScore).toBe(scores);
    });

    it('should load global ranking and schedule scroll when no club or tournament', () => {
        const scores = [{ sortingIndex: 2 }] as unknown as ScoreOfCompetitor[];
        component.club = undefined;
        component.tournament = undefined;
        component.numberOfDays = 30;
        component.competitor = { id: 11 } as Participant;
        rankingServiceSpy.getCompetitorsGlobalScoreRanking.mockReturnValue(of(scores));
        vi.spyOn(document, 'getElementById').mockReturnValue(null);
        vi.spyOn(component, 'scrollToScore').mockReturnValue(undefined);
        vi.useFakeTimers();

        component.getRanking();
        vi.advanceTimersByTime(500);

        expect(rankingServiceSpy.getCompetitorsGlobalScoreRanking).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsGlobalScoreRanking).toHaveBeenCalledWith(undefined, 30);
        expect(component.competitorsScore).toBe(scores);
        expect(component.scrollToScore).toHaveBeenCalled();
        vi.useRealTimers();
    });

    it('should emit closed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should download pdf by club when club has id', () => {
        const blob = new Blob(['pdf'], { type: 'application/pdf' });
        const anchorMock = { download: '', href: '', click: vi.fn().mockName('click') } as unknown as HTMLAnchorElement;
        component.club = { id: 3, name: 'Club PDF' } as Club;
        rankingServiceSpy.getCompetitorsScoreRankingByClubAsPdf.mockReturnValue(of(blob));
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:club');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadPDF();

        expect(rankingServiceSpy.getCompetitorsScoreRankingByClubAsPdf).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsScoreRankingByClubAsPdf).toHaveBeenCalledWith(3);
        expect(anchorMock.href).toBe('blob:club');
        expect((anchorMock.click as Mock)).toHaveBeenCalled();
    });

    it('should download pdf by tournament when tournament has id and no club', () => {
        const blob = new Blob(['pdf'], { type: 'application/pdf' });
        const anchorMock = { download: '', href: '', click: vi.fn().mockName('click') } as unknown as HTMLAnchorElement;
        component.club = undefined;
        component.tournament = { id: 4, name: 'Tournament PDF' } as Tournament;
        rankingServiceSpy.getCompetitorsScoreRankingByTournamentAsPdf.mockReturnValue(of(blob));
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:tournament');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadPDF();

        expect(rankingServiceSpy.getCompetitorsScoreRankingByTournamentAsPdf).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsScoreRankingByTournamentAsPdf).toHaveBeenCalledWith(4);
        expect(anchorMock.href).toBe('blob:tournament');
        expect((anchorMock.click as Mock)).toHaveBeenCalled();
    });

    it('should download global pdf when no club and no tournament', () => {
        const blob = new Blob(['pdf'], { type: 'application/pdf' });
        const anchorMock = { download: '', href: '', click: vi.fn().mockName('click') } as unknown as HTMLAnchorElement;
        component.club = undefined;
        component.tournament = undefined;
        component.numberOfDays = 14;
        rankingServiceSpy.getCompetitorsGlobalScoreRankingAsPdf.mockReturnValue(of(blob));
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:global');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadPDF();

        expect(rankingServiceSpy.getCompetitorsGlobalScoreRankingAsPdf).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getCompetitorsGlobalScoreRankingAsPdf).toHaveBeenCalledWith(undefined, 14);
        expect(anchorMock.href).toBe('blob:global');
        expect((anchorMock.click as Mock)).toHaveBeenCalled();
    });

    it('should scroll row into view when row exists', () => {
        const row = {
            scrollIntoView: vi.fn().mockName('scrollIntoView')
        } as unknown as HTMLElement;

        component.scrollToScore(row);

        expect((row.scrollIntoView as Mock)).toHaveBeenCalledTimes(1);

        expect((row.scrollIntoView as Mock)).toHaveBeenCalledWith({ behavior: 'smooth' });
    });

    it('should call getRanking when daysChanged is called', () => {
        vi.spyOn(component, 'getRanking').mockReturnValue(undefined);

        component.daysChanged();

        expect(component.getRanking).toHaveBeenCalled();
    });
});
