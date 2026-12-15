import type { MockedObject } from "vitest";
import { SimpleChange } from '@angular/core';
import { Duel } from '../../../../../models/duel';
import { DuelService } from '../../../../../services/duel.service';
import { MessageService } from '../../../../../services/message.service';
import { ScoreUpdatedService } from '../../../../../services/notifications/score-updated.service';
import { RbacService } from '../../../../../services/rbac/rbac.service';
import { of } from 'rxjs';
import { FaultComponent } from './fault.component';

describe('FaultComponent', () => {
    let component: FaultComponent;
    let duelServiceSpy: MockedObject<DuelService>;
    let scoreUpdatedServiceMock: MockedObject<ScoreUpdatedService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let translateServiceSpy: MockedObject<any>;
    let rbacServiceSpy: MockedObject<RbacService>;

    const buildDuel = (): Duel => {
        const d = new Duel();
        d.competitor1Score = [];
        d.competitor2Score = [];
        d.competitor1ScoreTime = [];
        d.competitor2ScoreTime = [];
        d.competitor1Fault = false;
        d.competitor2Fault = false;
        d.competitor1FaultTime = undefined;
        d.competitor2FaultTime = undefined;
        d.duration = 120;
        return d;
    };

    beforeEach(() => {
        duelServiceSpy = {
            update: vi.fn().mockName("DuelService.update")
        } as unknown as MockedObject<DuelService>;
        scoreUpdatedServiceMock = {
            isScoreUpdated: { next: vi.fn().mockName('next') }
        } as unknown as MockedObject<ScoreUpdatedService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        translateServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<any>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;

        component = new FaultComponent(duelServiceSpy, scoreUpdatedServiceMock as any, messageServiceSpy, translateServiceSpy, rbacServiceSpy);
        duelServiceSpy.update.mockReturnValue(of(buildDuel()));
        component.duel = buildDuel();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should call setTime when duel changes in ngOnChanges', () => {
        vi.spyOn(component, 'setTime').mockReturnValue(undefined);
        component.ngOnChanges({ duel: new SimpleChange(null, component.duel, true) });
        expect(component.setTime).toHaveBeenCalled();
    });

    it('should call setTime when left changes in ngOnChanges', () => {
        vi.spyOn(component, 'setTime').mockReturnValue(undefined);
        component.ngOnChanges({ left: new SimpleChange(false, true, false) });
        expect(component.setTime).toHaveBeenCalled();
    });

    it('should NOT call setTime when an unrelated input changes', () => {
        vi.spyOn(component, 'setTime').mockReturnValue(undefined);
        component.ngOnChanges({ locked: new SimpleChange(false, true, false) });
        expect(component.setTime).not.toHaveBeenCalled();
    });

    it('should set competitor1Fault and duration time when left=true, swapTeams=false, fault=true', () => {
        component.left = true;
        component.swapTeams = false;

        component.updateFault(true);

        expect(component.duel.competitor1Fault).toBe(true);
        expect(component.duel.competitor1FaultTime).toBe(120);
    });

    it('should clear competitor1FaultTime when fault is set to false', () => {
        component.left = true;
        component.swapTeams = false;
        component.duel.competitor1Fault = true;
        component.duel.competitor1FaultTime = 120;

        component.updateFault(false);

        expect(component.duel.competitor1Fault).toBe(false);
        expect(component.duel.competitor1FaultTime).toBeUndefined();
    });

    it('should set competitor2Fault when left=false and swapTeams=false', () => {
        component.left = false;
        component.swapTeams = false;

        component.updateFault(true);

        expect(component.duel.competitor2Fault).toBe(true);
        expect(component.duel.competitor2FaultTime).toBe(120);
    });

    it('should set timeRepresentation in seconds only when fault time < 60', () => {
        component.left = true;
        component.swapTeams = false;
        component.duel.competitor1FaultTime = 45;
        translateServiceSpy.translate.mockReturnValue('s');

        component.setTime();

        expect(component.timeRepresentation).toContain('45');
    });

    it('should set timeRepresentation with minutes and seconds when fault time >= 60', () => {
        component.left = true;
        component.swapTeams = false;
        component.duel.competitor1FaultTime = 90;
        translateServiceSpy.translate.mockReturnValue('x');

        component.setTime();

        expect(component.timeRepresentation).toContain('1');
        expect(component.timeRepresentation).toContain('30');
    });

    it('should set timeRepresentation to undefined when no fault time', () => {
        component.left = true;
        component.swapTeams = false;
        component.duel.competitor1FaultTime = undefined;

        component.setTime();

        expect(component.timeRepresentation).toBeUndefined();
    });

    it('should return empty string from tooltipText when timeRepresentation is empty', () => {
        component.timeRepresentation = '';
        expect(component.tooltipText()).toBe('');
    });

    it('should return html from tooltipText when timeRepresentation is set', () => {
        component.timeRepresentation = '2 min';
        translateServiceSpy.translate.mockReturnValue('fault');
        expect(component.tooltipText()).toContain('2 min');
    });

    it('should update mouseX and mouseY on updateCoordinates', () => {
        const event = { clientX: 300, clientY: 200 } as MouseEvent;
        component.updateCoordinates(event);
        expect(component.mouseX).toBe(300);
        expect(component.mouseY).toBe(200);
    });

    it('should clear mouseX and mouseY on clearCoordinates', () => {
        component.mouseX = 100;
        component.mouseY = 50;
        component.clearCoordinates({} as MouseEvent);
        expect(component.mouseX).toBeUndefined();
        expect(component.mouseY).toBeUndefined();
    });
});
