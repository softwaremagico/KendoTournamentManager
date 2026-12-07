import {of} from 'rxjs';
import {QrCode} from '../../models/qr-code.model';
import {Tournament} from '../../models/tournament';
import {QrService} from '../../services/qr.service';
import {RbacService} from '../../services/rbac/rbac.service';
import {UserSessionService} from '../../services/user-session.service';
import {TournamentQrCodeComponent} from './tournament-qr-code.component';
import {TournamentExtendedPropertiesService} from '../../services/tournament-extended-properties.service';
import {TournamentExtraPropertyKey} from '../../models/tournament-extra-property-key';
import {TournamentExtendedProperty} from '../../models/tournament-extended-property.model';

describe('TournamentQrCodeComponent', () => {
  let component: TournamentQrCodeComponent;
  let qrServiceSpy: jasmine.SpyObj<QrService>;
  let userSessionServiceSpy: jasmine.SpyObj<UserSessionService>;
  let rbacServiceSpy: jasmine.SpyObj<RbacService>;
  let propertiesSpy: jasmine.SpyObj<TournamentExtendedPropertiesService>;

  const createTournament = (id: number, name: string): Tournament => ({
    id,
    name,
    teamSize: 3,
    fightSize: 3,
    duelsDuration: 180,
    locked: false
  } as unknown as Tournament);

  beforeEach(() => {
    qrServiceSpy = jasmine.createSpyObj('QrService', [
      'getGuestsQr', 'getGuestsQrAsPdf', 'getRegistrationQr', 'getRegistrationQrAsPng', 'getRegistrationQrAsPdf', 'renewRegistrationQr'
    ]);
    userSessionServiceSpy = jasmine.createSpyObj('UserSessionService', ['getNightMode']);
    rbacServiceSpy = jasmine.createSpyObj('RbacService', ['isAllowed']);
    propertiesSpy = jasmine.createSpyObj('TournamentExtendedPropertiesService', ['getByTournament', 'add', 'update']);
    propertiesSpy.getByTournament.and.returnValue(of([]));

    component = new TournamentQrCodeComponent(
      qrServiceSpy,
      userSessionServiceSpy,
      rbacServiceSpy,
      propertiesSpy
    );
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
    userSessionServiceSpy.getNightMode.and.returnValue(false);
    qrServiceSpy.getGuestsQr.and.returnValue(of(response));

    component.ngOnInit();

    expect(userSessionServiceSpy.getNightMode).toHaveBeenCalled();
    expect(qrServiceSpy.getGuestsQr).toHaveBeenCalledOnceWith(tournament, false, 9090);
    expect(component.qrCode).toBe('data:image/png;base64,xyz');
    expect(component.link).toBe('https://example.org/t/11');
  });

  it('should set qrCode to undefined when qr response is empty', () => {
    component.tournament = createTournament(5, 'Regional');
    userSessionServiceSpy.getNightMode.and.returnValue(true);
    qrServiceSpy.getGuestsQr.and.returnValue(of(null as unknown as QrCode));

    component.ngOnInit();

    expect(component.qrCode).toBeUndefined();
  });

  it('should not call qr service on init when tournament is undefined', () => {
    component.tournament = undefined as unknown as Tournament;

    component.ngOnInit();

    expect(qrServiceSpy.getGuestsQr).not.toHaveBeenCalled();
  });

  it('should emit onClosed when closeDialog is called', () => {
    spyOn(component.closed, 'emit');

    component.closeDialog();

    expect(component.closed.emit).toHaveBeenCalledOnceWith();
  });

  it('should request pdf and trigger browser download when blob is returned', () => {
    const tournament = createTournament(8, 'National');
    const blob = new Blob(['pdf-content'], { type: 'application/pdf' });
    const anchorMock = {
      download: '',
      href: '',
      click: jasmine.createSpy('click')
    } as unknown as HTMLAnchorElement;

    component.tournament = tournament;
    qrServiceSpy.getGuestsQrAsPdf.and.returnValue(of(blob));
    spyOn(globalThis.URL, 'createObjectURL').and.returnValue('blob:mock-url');
    spyOn(document, 'createElement').and.returnValue(anchorMock as any);

    component.downloadQrAsPdf();

    expect(qrServiceSpy.getGuestsQrAsPdf).toHaveBeenCalledOnceWith(tournament);
    expect(globalThis.URL.createObjectURL).toHaveBeenCalled();
    expect(anchorMock.href).toBe('blob:mock-url');
    expect(anchorMock.download).toContain('Tournament -');
    expect((anchorMock.click as jasmine.Spy)).toHaveBeenCalled();
  });

  it('should not download when tournament is undefined', () => {
    component.tournament = undefined as unknown as Tournament;

    component.downloadQrAsPdf();

    expect(qrServiceSpy.getGuestsQrAsPdf).not.toHaveBeenCalled();
  });

  it('should load the registration qr code in registration mode', () => {
    const tournament = createTournament(12, 'Registration Cup');
    const response = {base64: 'data:image/png;base64,registration', content: 'https://example.org/#/register?invitation=jwt'} as QrCode;

    component.tournament = tournament;
    component.port = 9090;
    component.mode = 'registration';
    userSessionServiceSpy.getNightMode.and.returnValue(true);
    qrServiceSpy.getRegistrationQr.and.returnValue(of(response));

    component.ngOnInit();

    expect(qrServiceSpy.getRegistrationQr).toHaveBeenCalledOnceWith(tournament, true, 9090);
    expect(qrServiceSpy.getGuestsQr).not.toHaveBeenCalled();
    expect(component.qrCode).toBe(response.base64);
    expect(component.link).toBe(response.content);
  });

  it('saves the team selection option for this tournament', () => {
    component.tournament = createTournament(12, 'Registration Cup');
    component.mode = 'registration';
    qrServiceSpy.getRegistrationQr.and.returnValue(of({} as QrCode));
    rbacServiceSpy.isAllowed.and.returnValue(true);
    propertiesSpy.add.and.callFake(property => of(property));
    component.ngOnInit();

    component.onTeamSelectionChange(false);

    expect(propertiesSpy.add).toHaveBeenCalled();
    const saved: TournamentExtendedProperty = propertiesSpy.add.calls.mostRecent().args[0];
    expect(saved.propertyKey).toBe(TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION);
    expect(saved.propertyValue).toBe('false');
    expect(component.allowTeamSelection).toBeFalse();
  });

  it('updates an existing selection and restores it if saving fails', () => {
    component.tournament = createTournament(12, 'Registration Cup');
    component.mode = 'registration';
    const stored = new TournamentExtendedProperty(component.tournament,
      TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION, 'false');
    propertiesSpy.getByTournament.and.returnValue(of([stored]));
    propertiesSpy.update.and.returnValue(of(undefined as unknown as TournamentExtendedProperty));
    qrServiceSpy.getRegistrationQr.and.returnValue(of({} as QrCode));
    rbacServiceSpy.isAllowed.and.returnValue(true);
    component.ngOnInit();

    expect(component.allowTeamSelection).toBeFalse();
    component.onTeamSelectionChange(true);

    expect(propertiesSpy.update).toHaveBeenCalled();
    expect(component.allowTeamSelection).toBeFalse();
    expect(stored.propertyValue).toBe('false');
    expect(component.teamSelectionBusy).toBeFalse();
  });

  it('does not save while loading or without edit permission', () => {
    component.tournament = createTournament(12, 'Registration Cup');
    component.mode = 'registration';
    component.onTeamSelectionChange(false);
    component.teamSelectionBusy = false;
    rbacServiceSpy.isAllowed.and.returnValue(false);
    component.onTeamSelectionChange(false);
    expect(propertiesSpy.add).not.toHaveBeenCalled();
    expect(propertiesSpy.update).not.toHaveBeenCalled();
  });

  it('should copy the registration link to the clipboard', () => {
    const writeText = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText}});
    component.link = 'https://example.org/#/register?invitation=jwt';

    component.copyLink();

    expect(writeText).toHaveBeenCalledOnceWith(component.link);
  });

  it('should ask for confirmation in a themed popup before renewing', () => {
    component.tournament = createTournament(12, 'Registration Cup');
    component.mode = 'registration';
    rbacServiceSpy.isAllowed.and.returnValue(true);

    component.renewRegistrationQr();

    expect(component.showRenewConfirmation).toBeTrue();
    expect(qrServiceSpy.renewRegistrationQr).not.toHaveBeenCalled();
  });

  it('should renew the registration link and display the new qr code when confirmed', () => {
    const tournament = createTournament(12, 'Registration Cup');
    const response = {base64: 'data:image/png;base64,renewed', content: 'https://example.org/#/register?invitation=new'} as QrCode;

    component.tournament = tournament;
    component.port = 9090;
    component.mode = 'registration';
    component.qrCode = 'old';
    userSessionServiceSpy.getNightMode.and.returnValue(false);
    rbacServiceSpy.isAllowed.and.returnValue(true);
    qrServiceSpy.renewRegistrationQr.and.returnValue(of(response));

    component.renewRegistrationQr();
    component.confirmRenewRegistration();

    expect(component.showRenewConfirmation).toBeFalse();
    expect(qrServiceSpy.renewRegistrationQr).toHaveBeenCalledOnceWith(tournament, false, 9090);
    expect(component.qrCode).toBe(response.base64);
    expect(component.link).toBe(response.content);
  });

  it('should not renew the registration link when the confirmation is cancelled', () => {
    component.tournament = createTournament(12, 'Registration Cup');
    component.mode = 'registration';
    rbacServiceSpy.isAllowed.and.returnValue(true);

    component.renewRegistrationQr();
    component.cancelRenewRegistration();

    expect(component.showRenewConfirmation).toBeFalse();
    expect(qrServiceSpy.renewRegistrationQr).not.toHaveBeenCalled();
  });

  it('should download the registration qr code as png and pdf', () => {
    const tournament = createTournament(12, 'Registration Cup');
    const blob = new Blob(['image'], {type: 'image/png'});
    const anchorMock = {download: '', href: '', click: jasmine.createSpy('click')} as unknown as HTMLAnchorElement;

    component.tournament = tournament;
    component.port = 9090;
    component.mode = 'registration';
    userSessionServiceSpy.getNightMode.and.returnValue(false);
    qrServiceSpy.getRegistrationQrAsPng.and.returnValue(of(blob));
    qrServiceSpy.getRegistrationQrAsPdf.and.returnValue(of(blob));
    spyOn(globalThis.URL, 'createObjectURL').and.returnValue('blob:mock-url');
    spyOn(document, 'createElement').and.returnValue(anchorMock as any);

    component.downloadQrAsPng();
    component.downloadQrAsPdf();

    expect(qrServiceSpy.getRegistrationQrAsPng).toHaveBeenCalledOnceWith(tournament, false, 9090);
    expect(qrServiceSpy.getRegistrationQrAsPdf).toHaveBeenCalledOnceWith(tournament, 9090);
    expect(anchorMock.download).toContain('registration QR');
    expect((anchorMock.click as jasmine.Spy)).toHaveBeenCalledTimes(2);
  });
});
