import type { MockedObject } from "vitest";
import { BehaviorSubject, of } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { ParticipantFormComponent } from './participant-form.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { ParticipantService } from '../../services/participant.service';
import { ClubService } from '../../services/club.service';
import { PictureUpdatedService } from '../../services/notifications/picture-updated.service';
import { FileService } from '../../services/file.service';
import { MessageService } from '../../services/message.service';
import { Participant } from '../../models/participant';
import { Club } from '../../models/club';
import { ParticipantFormValidationFields } from './participant-form-validation-fields';

describe('ParticipantFormComponent', () => {
    let component: ParticipantFormComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let participantServiceSpy: MockedObject<ParticipantService>;
    let clubServiceSpy: MockedObject<ClubService>;
    let fileServiceSpy: MockedObject<FileService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let pictureUpdatedServiceMock: PictureUpdatedService;

    const club1: Club = { id: 1, name: 'Club A', country: 'ES', city: 'Madrid' } as Club;
    const club2: Club = { id: 2, name: 'Club B', country: 'IT', city: 'Rome' } as Club;

    const buildParticipant = (id?: number): Participant => ({
        id,
        name: 'John',
        lastname: 'Doe',
        idCard: 'ABC123',
        club: club1
    } as Participant);

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        participantServiceSpy = {
            add: vi.fn().mockName("ParticipantService.add"),
            update: vi.fn().mockName("ParticipantService.update")
        } as unknown as MockedObject<ParticipantService>;
        clubServiceSpy = {
            getAll: vi.fn().mockName("ClubService.getAll")
        } as unknown as MockedObject<ClubService>;
        fileServiceSpy = {
            getParticipantPicture: vi.fn().mockName("FileService.getParticipantPicture"),
            deleteParticipantPicture: vi.fn().mockName("FileService.deleteParticipantPicture")
        } as unknown as MockedObject<FileService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;

        pictureUpdatedServiceMock = {
            isPictureUpdated: new BehaviorSubject<string>('')
        } as PictureUpdatedService;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.translate.mockReturnValue('validation error');
        clubServiceSpy.getAll.mockReturnValue(of([club1, club2]));
        fileServiceSpy.getParticipantPicture.mockReturnValue(of(null) as any);
        fileServiceSpy.deleteParticipantPicture.mockReturnValue(of({}) as any);

        component = new ParticipantFormComponent(rbacServiceSpy, translocoServiceSpy, biitSnackbarServiceSpy, participantServiceSpy, clubServiceSpy, pictureUpdatedServiceMock, fileServiceSpy, messageServiceSpy);

        component.participant = buildParticipant(1);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load clubs in constructor and build translatedClubs', () => {
        expect(clubServiceSpy.getAll).toHaveBeenCalled();
        expect((component as any).clubs).toHaveLength(2);
        expect((component as any).translatedClubs).toHaveLength(2);
    });

    it('should initialize participant picture from pictureUpdated stream', () => {
        component.ngOnInit();
        pictureUpdatedServiceMock.isPictureUpdated.next('base64-updated');

        expect(component.participantPicture).toBe('base64-updated');
    });

    it('should load participant picture when participant has id', () => {
        fileServiceSpy.getParticipantPicture.mockReturnValue(of({ base64: 'base64-image' } as any));

        component.ngOnInit();

        expect(fileServiceSpy.getParticipantPicture).toHaveBeenCalledWith(component.participant);
        expect(component.participantPicture).toBe('base64-image');
    });

    it('should validate successfully with valid participant', () => {
        const result = (component as any).validate();

        expect(result).toBe(true);
        expect((component as any).errors.size).toBe(0);
    });

    it('should fail validation when name is empty', () => {
        component.participant.name = '';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(ParticipantFormValidationFields.NAME_ERRORS)).toBe(true);
    });

    it('should fail validation when lastname is empty', () => {
        component.participant.lastname = '';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(ParticipantFormValidationFields.LASTNAME_ERRORS)).toBe(true);
    });

    it('should fail validation when idCard exceeds max length', () => {
        component.participant.idCard = 'X'.repeat(100);

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(ParticipantFormValidationFields.ID_CARD_ERRORS)).toBe(true);
    });

    it('should call update when participant has id on save', () => {
        participantServiceSpy.update.mockReturnValue(of(component.participant));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.onSave();

        expect(participantServiceSpy.update).toHaveBeenCalledWith(component.participant);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should call add when participant has no id on save', () => {
        component.participant = buildParticipant(undefined);
        participantServiceSpy.add.mockReturnValue(of(component.participant));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.onSave();

        expect(participantServiceSpy.add).toHaveBeenCalledWith(component.participant);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should show warning and stop save when validation fails', () => {
        component.participant.name = '';

        component.onSave();

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('validation error', NotificationType.WARNING);
        expect(participantServiceSpy.update).not.toHaveBeenCalled();
        expect(participantServiceSpy.add).not.toHaveBeenCalled();
    });

    it('should set club by id in setClub', () => {
        component.participant.club = undefined as any;

        component.setClub('2');

        expect(component.participant.club!.id).toBe(2);
    });

    it('should delete picture and clear participantPicture', () => {
        component.participantPicture = 'some-image';

        component.deletePicture();

        expect(fileServiceSpy.deleteParticipantPicture).toHaveBeenCalledWith(component.participant);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('pictureDeleted');
        expect(component.participantPicture).toBeUndefined();
    });
});
