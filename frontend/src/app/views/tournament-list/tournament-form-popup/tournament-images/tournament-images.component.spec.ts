import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { TournamentImagesComponent } from './tournament-images.component';
import { RbacService } from '../../../../services/rbac/rbac.service';
import { MessageService } from '../../../../services/message.service';
import { FileService } from '../../../../services/file.service';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TournamentExtendedPropertiesService } from '../../../../services/tournament-extended-properties.service';
import { TournamentService } from '../../../../services/tournament.service';
import { Tournament } from '../../../../models/tournament';
import { TournamentScore } from '../../../../models/tournament-score.model';
import { TournamentImageType } from '../../../../models/tournament-image-type';
import { TournamentExtendedProperty } from '../../../../models/tournament-extended-property.model';

describe('TournamentImagesComponent', () => {
    let component: TournamentImagesComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let fileServiceSpy: MockedObject<FileService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let tournamentExtendedPropertiesServiceSpy: MockedObject<TournamentExtendedPropertiesService>;
    let tournamentServiceSpy: MockedObject<TournamentService>;

    const buildTournament = (): Tournament => {
        const t = new Tournament();
        t.id = 1;
        t.name = 'Test Tournament';
        t.tournamentScore = new TournamentScore();
        return t;
    };

    const buildPicture = (base64: string) => ({ base64 });

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage"),
            handleError: vi.fn().mockName("MessageService.handleError")
        } as unknown as MockedObject<MessageService>;
        fileServiceSpy = {
            getTournamentPicture: vi.fn().mockName("FileService.getTournamentPicture"),
            setTournamentFilePicture: vi.fn().mockName("FileService.setTournamentFilePicture"),
            deleteTournamentPicture: vi.fn().mockName("FileService.deleteTournamentPicture")
        } as unknown as MockedObject<FileService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        tournamentExtendedPropertiesServiceSpy = {
            getByTournamentAndKey: vi.fn().mockName("TournamentExtendedPropertiesService.getByTournamentAndKey"),
            update: vi.fn().mockName("TournamentExtendedPropertiesService.update")
        } as unknown as MockedObject<TournamentExtendedPropertiesService>;
        tournamentServiceSpy = {
            getParticipantDiploma: vi.fn().mockName("TournamentService.getParticipantDiploma"),
            getParticipantAccreditation: vi.fn().mockName("TournamentService.getParticipantAccreditation")
        } as unknown as MockedObject<TournamentService>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        fileServiceSpy.getTournamentPicture.mockReturnValue(of(null) as any);
        fileServiceSpy.deleteTournamentPicture.mockReturnValue(of(null) as any);
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of(null) as any);
        tournamentExtendedPropertiesServiceSpy.update.mockReturnValue(of({} as TournamentExtendedProperty));
        translocoServiceSpy.translate.mockReturnValue('translated text');
        tournamentServiceSpy.getParticipantDiploma.mockReturnValue(of(new Blob(['test'])));
        tournamentServiceSpy.getParticipantAccreditation.mockReturnValue(of(new Blob(['test'])));

        component = new TournamentImagesComponent(rbacServiceSpy, messageServiceSpy, fileServiceSpy, translocoServiceSpy, tournamentExtendedPropertiesServiceSpy, tournamentServiceSpy);
        component.tournament = buildTournament();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load images on ngOnInit', () => {
        component.ngOnInit();

        expect(fileServiceSpy.getTournamentPicture).toHaveBeenCalledWith(component.tournament, TournamentImageType.DIPLOMA);
        expect(fileServiceSpy.getTournamentPicture).toHaveBeenCalledWith(component.tournament, TournamentImageType.BANNER);
        expect(fileServiceSpy.getTournamentPicture).toHaveBeenCalledWith(component.tournament, TournamentImageType.PHOTO);
        expect(fileServiceSpy.getTournamentPicture).toHaveBeenCalledWith(component.tournament, TournamentImageType.ACCREDITATION);
    });

    it('should set image properties when pictures are loaded', () => {
        fileServiceSpy.getTournamentPicture.mockImplementation((_tournament: any, type: any) => {
            return of({ base64: 'base64img_' + type } as any);
        });

        component.ngOnInit();

        expect((component as any).diplomaImage).toBe('base64img_' + TournamentImageType.DIPLOMA);
        expect((component as any).bannerImage).toBe('base64img_' + TournamentImageType.BANNER);
        expect((component as any).accreditationImage).toBe('base64img_' + TournamentImageType.ACCREDITATION);
    });

    it('should set image properties to null when pictures are not found', () => {
        fileServiceSpy.getTournamentPicture.mockReturnValue(of(null) as any);

        component.ngOnInit();

        expect((component as any).diplomaImage).toBeNull();
        expect((component as any).bannerImage).toBeNull();
        expect((component as any).accreditationImage).toBeNull();
    });

    it('should set nameLine from extended property in ngOnInit', () => {
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: '0.5' } as TournamentExtendedProperty));

        component.ngOnInit();

        expect((component as any).nameLine).toBe(50);
    });

    it('should set nameLine to componentHeight/2 when property is zero', () => {
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: '0' } as any));

        component.ngOnInit();

        expect((component as any).nameLine).toBe((component as any).componentHeight / 2);
    });

    it('should set nameLine to 50 when property is null', () => {
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of(null) as any);

        component.ngOnInit();

        expect((component as any).nameLine).toBe(50);
    });

    it('should increment nameLine by 1 when moveLineUp is called', () => {
        (component as any).nameLine = 40;
        tournamentExtendedPropertiesServiceSpy.update.mockReturnValue(of({} as TournamentExtendedProperty));

        component.moveLineUp();

        expect((component as any).nameLine).toBe(41);
    });

    it('should increment nameLine by 5 when moveLineUpFast is called', () => {
        (component as any).nameLine = 40;

        component.moveLineUpFast();

        expect((component as any).nameLine).toBe(45);
    });

    it('should decrement nameLine by 1 when moveLineDown is called', () => {
        (component as any).nameLine = 40;

        component.moveLineDown();

        expect((component as any).nameLine).toBe(39);
    });

    it('should decrement nameLine by 5 when moveLineDownFast is called', () => {
        (component as any).nameLine = 40;

        component.moveLineDownFast();

        expect((component as any).nameLine).toBe(35);
    });

    it('should clamp nameLine to 0 when going below 0', () => {
        (component as any).nameLine = 2;

        component.moveLineDownFast();

        expect((component as any).nameLine).toBe(0);
    });

    it('should clamp nameLine to 100 when exceeding 100', () => {
        (component as any).nameLine = 98;

        component.moveLineUpFast();

        expect((component as any).nameLine).toBe(100);
    });

    it('should calculate line position correctly in getLinePosition', () => {
        const componentHeight = (component as any).componentHeight;
        (component as any).nameLine = 50;

        const position = component.getLinePosition();

        expect(position).toBe(Math.ceil(componentHeight * 0.99 - componentHeight * 0.99 * 0.5));
    });

    it('should delete picture and refresh images when deletePicture is called', () => {
        vi.spyOn(component as any, 'refreshImages').mockReturnValue(undefined);

        component.deletePicture(TournamentImageType.BANNER);

        expect(fileServiceSpy.deleteTournamentPicture).toHaveBeenCalledWith(component.tournament, TournamentImageType.BANNER);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('pictureDeleted');
        expect((component as any).refreshImages).toHaveBeenCalled();
    });

    it('should download diploma preview and trigger file download', () => {
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:http://localhost');
        vi.spyOn(document, 'createElement');

        component.downloadPreview(TournamentImageType.DIPLOMA);

        expect(tournamentServiceSpy.getParticipantDiploma).toHaveBeenCalledWith(1, expect.any(Object));
    });

    it('should download accreditation preview for non-diploma types', () => {
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:http://localhost');

        component.downloadPreview(TournamentImageType.ACCREDITATION);

        expect(tournamentServiceSpy.getParticipantAccreditation).toHaveBeenCalledWith(1, expect.any(Object), undefined);
    });

    it('should show error when uploaded file is too small', () => {
        const file = new File(['hi'], 'image.png', { type: 'image/png' });
        const input = document.createElement('input');
        Object.defineProperty(input, 'files', {
            get: () => ({ item: () => file, length: 1 } as any)
        });

        component.handleFileInput({ currentTarget: input } as any, TournamentImageType.DIPLOMA);

        expect(messageServiceSpy.errorMessage).toHaveBeenCalledWith('translated text');
    });
});

describe('TournamentImagesComponent translations', () => {
    it('renders translated tab names and updates them when the language changes', async () => {
        await TestBed.configureTestingModule({
            imports: [
                TournamentImagesComponent,
                TranslocoTestingModule.forRoot({
                    langs: {
                        en: { banner: 'Banner', diplomas: 'Diplomas', accreditation: 'Accreditation', defaultPicture: 'Default picture' },
                        es: { banner: 'Cartel', diplomas: 'Diplomas', accreditation: 'Acreditación', defaultPicture: 'Imagen por defecto' }
                    },
                    translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en', reRenderOnLangChange: true },
                    preloadLangs: true
                })
            ],
            providers: [
                { provide: RbacService, useValue: { isAllowed: () => false } },
                { provide: MessageService, useValue: {} },
                { provide: FileService, useValue: { getTournamentPicture: () => of(null) } },
                { provide: TournamentExtendedPropertiesService, useValue: { getByTournamentAndKey: () => of(null) } },
                { provide: TournamentService, useValue: {} }
            ]
        }).compileComponents();

        const fixture = TestBed.createComponent(TournamentImagesComponent);
        fixture.componentInstance.tournament = Object.assign(new Tournament(), { id: 1 });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const tabNames = () => fixture.debugElement.queryAll(By.css('biit-tab'))
            .map(tab => tab.componentInstance.name);
        expect(tabNames()).toEqual(['Banner', 'Diplomas', 'Accreditation', 'Default picture']);

        TestBed.inject(TranslocoService).setActiveLang('es');
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(tabNames()).toEqual(['Cartel', 'Diplomas', 'Acreditación', 'Imagen por defecto']);
    });
});
