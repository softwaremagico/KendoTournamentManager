import type { MockedObject } from "vitest";
import { of, Subject } from 'rxjs';
import { WebcamImage, WebcamInitError } from 'ngx-webcam';
import { ParticipantPictureDialogBoxComponent } from './participant-picture-dialog-box.component';
import { RbacService } from '../../../../services/rbac/rbac.service';
import { MessageService } from '../../../../services/message.service';
import { FileService } from '../../../../services/file.service';
import { TranslocoService } from '@jsverse/transloco';
import { PictureUpdatedService } from '../../../../services/notifications/picture-updated.service';
import { Participant } from '../../../../models/participant';
import { ParticipantImage } from '../../../../models/participant-image.model';

describe('ParticipantPictureDialogBoxComponent', () => {
    let component: ParticipantPictureDialogBoxComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let fileServiceSpy: MockedObject<FileService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let pictureUpdatedServiceMock: PictureUpdatedService;

    const createParticipant = (): Participant => ({
        id: 1,
        name: 'John',
        lastname: 'Doe',
        idCard: 'ID-1',
        hasAvatar: false,
        locked: false
    } as unknown as Participant);

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            warningMessage: vi.fn().mockName("MessageService.warningMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage")
        } as unknown as MockedObject<MessageService>;
        fileServiceSpy = {
            setBase64Picture: vi.fn().mockName("FileService.setBase64Picture"),
            setParticipantFilePicture: vi.fn().mockName("FileService.setParticipantFilePicture"),
            deleteParticipantPicture: vi.fn().mockName("FileService.deleteParticipantPicture")
        } as unknown as MockedObject<FileService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        pictureUpdatedServiceMock = {
            isPictureUpdated: new Subject<string>()
        } as PictureUpdatedService;

        translocoServiceSpy.translate.mockReturnValue('invalid-size');

        component = new ParticipantPictureDialogBoxComponent(rbacServiceSpy, messageServiceSpy, fileServiceSpy, translocoServiceSpy, pictureUpdatedServiceMock);
        component.participant = createParticipant();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should update facing mode and video options when switchCamera is called', () => {
        component.facingMode = 0;

        component.switchCamera();

        expect(component.facingMode).toBe(1);
        expect(component.videoOptions.facingMode).toEqual({ ideal: 'user' } as any);
    });

    it('should emit error message when errorHandler is called', () => {
        const error = { message: 'camera error' } as WebcamInitError;

        component.errorHandler(error);

        expect(messageServiceSpy.errorMessage).toHaveBeenCalledTimes(1);

        expect(messageServiceSpy.errorMessage).toHaveBeenCalledWith('camera error');
    });

    it('should show a translated warning when no camera is found', () => {
        const error = {
            message: 'The object can not be found here.',
            mediaStreamError: new DOMException('The object can not be found here.', 'NotFoundError')
        } as WebcamInitError;

        component.errorHandler(error);

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('cameraNotFound');
        expect(messageServiceSpy.errorMessage).not.toHaveBeenCalled();
    });

    it('should add picture, emit imageClicked and keep only last 5 pictures', () => {
        vi.spyOn(component.imageClicked, 'emit').mockReturnValue(undefined);

        for (let i = 0; i < 6; i++) {
            component.pictureHandler({ imageAsDataUrl: `img-${i}` } as WebcamImage);
        }

        expect(component.pictures).toHaveLength(5);
        expect(component.pictures[0]).toBe('img-1');
        expect(component.pictures[4]).toBe('img-5');
        expect(component.imageClicked.emit).toHaveBeenCalledTimes(6);
    });

    it('should trigger clickOnCamera stream and set selected picture on takePicture', () => {
        component.pictures = ['a', 'b', 'c'];
        let emitted = false;
        component.clickOnCamera.subscribe(() => {
            emitted = true;
        });

        component.takePicture();

        expect(emitted).toBe(true);
        expect(component.selectedPicture).toBe(2);
    });

    it('should save selected base64 image and notify update', () => {
        component.pictures = ['data:image/png;base64,abc'];
        component.selectedPicture = 0;
        const updated = { base64: 'data:image/png;base64,abc' } as ParticipantImage;
        fileServiceSpy.setBase64Picture.mockReturnValue(of(updated));
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        const updateSpy = vi.spyOn(pictureUpdatedServiceMock.isPictureUpdated, 'next').mockReturnValue(undefined);

        component.saveImage();

        expect(fileServiceSpy.setBase64Picture).toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoPictureStored');
        expect(updateSpy).toHaveBeenCalledWith('data:image/png;base64,abc');
        expect(component.participant.hasAvatar).toBe(true);
        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should toggle selected image when same image is clicked twice', () => {
        component.selectImage(2);
        expect(component.selectedPicture).toBe(2);

        component.selectImage(2);
        expect(component.selectedPicture).toBeUndefined();
    });

    it('should show invalid size error when selected file size is out of range', () => {
        const tiny = new File(['x'], 'tiny.png', { type: 'image/png' });
        const input = document.createElement('input');
        const fileList = {
            length: 1,
            item: (_index: number) => tiny
        } as unknown as FileList;

        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => fileList
        });

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(messageServiceSpy.errorMessage).toHaveBeenCalledWith('invalid-size');
        expect(fileServiceSpy.setParticipantFilePicture).not.toHaveBeenCalled();
    });

    it('should upload selected file when file size is valid', () => {
        const validContent = 'x'.repeat(5000);
        const file = new File([validContent], 'valid.png', { type: 'image/png' });
        const input = document.createElement('input');
        const fileList = {
            length: 1,
            item: (_index: number) => file
        } as unknown as FileList;

        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => fileList
        });

        fileServiceSpy.setParticipantFilePicture.mockReturnValue(of({ base64: 'img' } as ParticipantImage));
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        const updateSpy = vi.spyOn(pictureUpdatedServiceMock.isPictureUpdated, 'next').mockReturnValue(undefined);

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(fileServiceSpy.setParticipantFilePicture).toHaveBeenCalledTimes(1);

        expect(fileServiceSpy.setParticipantFilePicture).toHaveBeenCalledWith(file, component.participant);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoPictureStored');
        expect(updateSpy).toHaveBeenCalledWith('img');
        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should delete picture and show confirmation message', () => {
        fileServiceSpy.deleteParticipantPicture.mockReturnValue(of(undefined));

        component.deletePicture();

        expect(fileServiceSpy.deleteParticipantPicture).toHaveBeenCalledTimes(1);

        expect(fileServiceSpy.deleteParticipantPicture).toHaveBeenCalledWith(component.participant);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('pictureDeleted');
    });
});
