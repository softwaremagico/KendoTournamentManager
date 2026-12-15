import type { Mock, MockedObject } from "vitest";
import { of } from 'rxjs';
import { QrCode } from '../../models/qr-code.model';
import { Tournament } from '../../models/tournament';
import { QrService } from '../../services/qr.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { UserSessionService } from '../../services/user-session.service';
import { TournamentQrCodeComponent } from './tournament-qr-code.component';
import { TournamentExtendedPropertiesService } from '../../services/tournament-extended-properties.service';
import { TournamentExtraPropertyKey } from '../../models/tournament-extra-property-key';
import { TournamentExtendedProperty } from '../../models/tournament-extended-property.model';

describe('TournamentQrCodeComponent', () => {
    let component: TournamentQrCodeComponent;
    let qrServiceSpy: MockedObject<QrService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let propertiesSpy: MockedObject<TournamentExtendedPropertiesService>;

    const createTournament = (id: number, name: string): Tournament => ({
        id,
        name,
        teamSize: 3,
        fightSize: 3,
        duelsDuration: 180,
        locked: false
    } as unknown as Tournament);

    beforeEach(() => {
        qrServiceSpy = {
            getGuestsQr: vi.fn().mockName("QrService.getGuestsQr"),
            getGuestsQrAsPdf: vi.fn().mockName("QrService.getGuestsQrAsPdf"),
            getRegistrationQr: vi.fn().mockName("QrService.getRegistrationQr"),
            getRegistrationQrAsPng: vi.fn().mockName("QrService.getRegistrationQrAsPng"),
            getRegistrationQrAsPdf: vi.fn().mockName("QrService.getRegistrationQrAsPdf"),
            renewRegistrationQr: vi.fn().mockName("QrService.renewRegistrationQr")
        } as unknown as MockedObject<QrService>;
        userSessionServiceSpy = {
            getNightMode: vi.fn().mockName("UserSessionService.getNightMode")
        } as unknown as MockedObject<UserSessionService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        propertiesSpy = {
            getByTournament: vi.fn().mockName("TournamentExtendedPropertiesService.getByTournament"),
            add: vi.fn().mockName("TournamentExtendedPropertiesService.add"),
            update: vi.fn().mockName("TournamentExtendedPropertiesService.update")
        } as unknown as MockedObject<TournamentExtendedPropertiesService>;
        propertiesSpy.getByTournament.mockReturnValue(of([]));

        component = new TournamentQrCodeComponent(qrServiceSpy, userSessionServiceSpy, rbacServiceSpy, propertiesSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load tournament qr code and link on init when tournament exists', () => {
        const tournament = createTournament(11, 'Open Cup');
        const response = {
            base64: 'data:image/png;base64,xyz',
            content: 'https://example.org/t/11'
        } as unknown as QrCode;

        component.tournament = tournament;
        component.port = 9090;
        userSessionServiceSpy.getNightMode.mockReturnValue(false);
        qrServiceSpy.getGuestsQr.mockReturnValue(of(response));

        component.ngOnInit();

        expect(userSessionServiceSpy.getNightMode).toHaveBeenCalled();
        expect(qrServiceSpy.getGuestsQr).toHaveBeenCalledTimes(1);
        expect(qrServiceSpy.getGuestsQr).toHaveBeenCalledWith(tournament, false, 9090);
        expect(component.qrCode).toBe('data:image/png;base64,xyz');
        expect(component.link).toBe('https://example.org/t/11');
    });

    it('should set qrCode to undefined when qr response is empty', () => {
        component.tournament = createTournament(5, 'Regional');
        userSessionServiceSpy.getNightMode.mockReturnValue(true);
        qrServiceSpy.getGuestsQr.mockReturnValue(of(null as unknown as QrCode));

        component.ngOnInit();

        expect(component.qrCode).toBeUndefined();
    });

    it('should not call qr service on init when tournament is undefined', () => {
        component.tournament = undefined as unknown as Tournament;

        component.ngOnInit();

        expect(qrServiceSpy.getGuestsQr).not.toHaveBeenCalled();
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should request pdf and trigger browser download when blob is returned', () => {
        const tournament = createTournament(8, 'National');
        const blob = new Blob(['pdf-content'], { type: 'application/pdf' });
        const anchorMock = {
            download: '',
            href: '',
            click: vi.fn().mockName('click')
        } as unknown as HTMLAnchorElement;

        component.tournament = tournament;
        qrServiceSpy.getGuestsQrAsPdf.mockReturnValue(of(blob));
        vi.spyOn(globalThis.URL, 'createObjectURL').mockReturnValue('blob:mock-url');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadQrAsPdf();

        expect(qrServiceSpy.getGuestsQrAsPdf).toHaveBeenCalledTimes(1);

        expect(qrServiceSpy.getGuestsQrAsPdf).toHaveBeenCalledWith(tournament);
        expect(globalThis.URL.createObjectURL).toHaveBeenCalled();
        expect(anchorMock.href).toBe('blob:mock-url');
        expect(anchorMock.download).toContain('Tournament -');
        expect((anchorMock.click as Mock)).toHaveBeenCalled();
    });

    it('should not download when tournament is undefined', () => {
        component.tournament = undefined as unknown as Tournament;

        component.downloadQrAsPdf();

        expect(qrServiceSpy.getGuestsQrAsPdf).not.toHaveBeenCalled();
    });

    it('should load the registration qr code in registration mode', () => {
        const tournament = createTournament(12, 'Registration Cup');
        const response = { base64: 'data:image/png;base64,registration', content: 'https://example.org/#/register?invitation=jwt' } as QrCode;

        component.tournament = tournament;
        component.port = 9090;
        component.mode = 'registration';
        userSessionServiceSpy.getNightMode.mockReturnValue(true);
        qrServiceSpy.getRegistrationQr.mockReturnValue(of(response));

        component.ngOnInit();

        expect(qrServiceSpy.getRegistrationQr).toHaveBeenCalledTimes(1);

        expect(qrServiceSpy.getRegistrationQr).toHaveBeenCalledWith(tournament, true, 9090);
        expect(qrServiceSpy.getGuestsQr).not.toHaveBeenCalled();
        expect(component.qrCode).toBe(response.base64);
        expect(component.link).toBe(response.content);
    });

    it('saves the team selection option for this tournament', () => {
        component.tournament = createTournament(12, 'Registration Cup');
        component.mode = 'registration';
        qrServiceSpy.getRegistrationQr.mockReturnValue(of({} as QrCode));
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        propertiesSpy.add.mockImplementation(property => of(property));
        component.ngOnInit();

        component.onTeamSelectionChange(false);

        expect(propertiesSpy.add).toHaveBeenCalled();
        const saved: TournamentExtendedProperty = vi.mocked(propertiesSpy.add).mock.lastCall![0];
        expect(saved.propertyKey).toBe(TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION);
        expect(saved.propertyValue).toBe('false');
        expect(component.allowTeamSelection).toBe(false);
    });

    it('updates an existing selection and restores it if saving fails', () => {
        component.tournament = createTournament(12, 'Registration Cup');
        component.mode = 'registration';
        const stored = new TournamentExtendedProperty(component.tournament, TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION, 'false');
        propertiesSpy.getByTournament.mockReturnValue(of([stored]));
        propertiesSpy.update.mockReturnValue(of(undefined as unknown as TournamentExtendedProperty));
        qrServiceSpy.getRegistrationQr.mockReturnValue(of({} as QrCode));
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        component.ngOnInit();

        expect(component.allowTeamSelection).toBe(false);
        component.onTeamSelectionChange(true);

        expect(propertiesSpy.update).toHaveBeenCalled();
        expect(component.allowTeamSelection).toBe(false);
        expect(stored.propertyValue).toBe('false');
        expect(component.teamSelectionBusy).toBe(false);
    });

    it('does not save while loading or without edit permission', () => {
        component.tournament = createTournament(12, 'Registration Cup');
        component.mode = 'registration';
        component.onTeamSelectionChange(false);
        component.teamSelectionBusy = false;
        rbacServiceSpy.isAllowed.mockReturnValue(false);
        component.onTeamSelectionChange(false);
        expect(propertiesSpy.add).not.toHaveBeenCalled();
        expect(propertiesSpy.update).not.toHaveBeenCalled();
    });

    it('should copy the registration link to the clipboard', () => {
        const writeText = vi.fn().mockName('writeText').mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        component.link = 'https://example.org/#/register?invitation=jwt';

        component.copyLink();

        expect(writeText).toHaveBeenCalledTimes(1);

        expect(writeText).toHaveBeenCalledWith(component.link);
    });

    it('should ask for confirmation in a themed popup before renewing', () => {
        component.tournament = createTournament(12, 'Registration Cup');
        component.mode = 'registration';
        rbacServiceSpy.isAllowed.mockReturnValue(true);

        component.renewRegistrationQr();

        expect(component.showRenewConfirmation).toBe(true);
        expect(qrServiceSpy.renewRegistrationQr).not.toHaveBeenCalled();
    });

    it('should renew the registration link and display the new qr code when confirmed', () => {
        const tournament = createTournament(12, 'Registration Cup');
        const response = { base64: 'data:image/png;base64,renewed', content: 'https://example.org/#/register?invitation=new' } as QrCode;

        component.tournament = tournament;
        component.port = 9090;
        component.mode = 'registration';
        component.qrCode = 'old';
        userSessionServiceSpy.getNightMode.mockReturnValue(false);
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        qrServiceSpy.renewRegistrationQr.mockReturnValue(of(response));

        component.renewRegistrationQr();
        component.confirmRenewRegistration();

        expect(component.showRenewConfirmation).toBe(false);
        expect(qrServiceSpy.renewRegistrationQr).toHaveBeenCalledTimes(1);
        expect(qrServiceSpy.renewRegistrationQr).toHaveBeenCalledWith(tournament, false, 9090);
        expect(component.qrCode).toBe(response.base64);
        expect(component.link).toBe(response.content);
    });

    it('should not renew the registration link when the confirmation is cancelled', () => {
        component.tournament = createTournament(12, 'Registration Cup');
        component.mode = 'registration';
        rbacServiceSpy.isAllowed.mockReturnValue(true);

        component.renewRegistrationQr();
        component.cancelRenewRegistration();

        expect(component.showRenewConfirmation).toBe(false);
        expect(qrServiceSpy.renewRegistrationQr).not.toHaveBeenCalled();
    });

    it('should download the registration qr code as png and pdf', () => {
        const tournament = createTournament(12, 'Registration Cup');
        const blob = new Blob(['image'], { type: 'image/png' });
        const anchorMock = { download: '', href: '', click: vi.fn().mockName('click') } as unknown as HTMLAnchorElement;

        component.tournament = tournament;
        component.port = 9090;
        component.mode = 'registration';
        userSessionServiceSpy.getNightMode.mockReturnValue(false);
        qrServiceSpy.getRegistrationQrAsPng.mockReturnValue(of(blob));
        qrServiceSpy.getRegistrationQrAsPdf.mockReturnValue(of(blob));
        vi.spyOn(globalThis.URL, 'createObjectURL').mockReturnValue('blob:mock-url');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadQrAsPng();
        component.downloadQrAsPdf();

        expect(qrServiceSpy.getRegistrationQrAsPng).toHaveBeenCalledTimes(1);

        expect(qrServiceSpy.getRegistrationQrAsPng).toHaveBeenCalledWith(tournament, false, 9090);
        expect(qrServiceSpy.getRegistrationQrAsPdf).toHaveBeenCalledTimes(1);
        expect(qrServiceSpy.getRegistrationQrAsPdf).toHaveBeenCalledWith(tournament, 9090);
        expect(anchorMock.download).toContain('registration QR');
        expect((anchorMock.click as Mock)).toHaveBeenCalledTimes(2);
    });
});
