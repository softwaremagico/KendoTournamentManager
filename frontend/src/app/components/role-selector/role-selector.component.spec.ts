import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RoleSelectorComponent } from './role-selector.component';
import { Tournament } from '../../models/tournament';
import { NO_ERRORS_SCHEMA } from '@angular/core';

describe('RoleSelectorComponent', () => {
    let component: RoleSelectorComponent;
    let fixture: ComponentFixture<RoleSelectorComponent>;
    let tournament: Tournament;

    beforeEach(async () => {
        TestBed.overrideComponent(RoleSelectorComponent, {
            set: { template: '' }
        });

        await TestBed.configureTestingModule({
            imports: [RoleSelectorComponent],
            schemas: [NO_ERRORS_SCHEMA]
        })
            .compileComponents();

        fixture = TestBed.createComponent(RoleSelectorComponent);
        component = fixture.componentInstance;

        tournament = {
            id: 1,
            name: 'Test Tournament'
        } as Tournament;

        fixture.detectChanges();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize roles as empty array', () => {
        expect(component.roles).toEqual([]);
    });

    it('should have roleTypes populated from RoleType.toArray()', () => {
        expect(component.roleTypes.length).toBeGreaterThan(0);
    });

    it('should select a role when checked is true', () => {
        const roleType = component.roleTypes[0];
        component.select(roleType);
        expect(component.roles).toContain(roleType);
    });

    it('should deselect a role when checked is false', () => {
        const roleType = component.roleTypes[0];
        component.select(roleType);
        expect(component.roles).toContain(roleType);

        component.deselect(roleType);
        expect(component.roles).not.toContain(roleType);
    });

    it('should select multiple roles', () => {
        const role1 = component.roleTypes[0];
        const role2 = component.roleTypes[1];

        component.select(role1);
        component.select(role2);

        expect(component.roles).toHaveLength(2);
        expect(component.roles).toContain(role1);
        expect(component.roles).toContain(role2);
    });

    it('should emit onClosed with tournament, roles and newOnes flag when setRoles is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        component.tournament = tournament;
        const roleType = component.roleTypes[0];
        component.select(roleType);

        component.setRoles(true);

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith({
            tournament: tournament,
            roles: [roleType],
            newOnes: true
        });
    });

    it('should emit onClosed without payload when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should emit onClosed with newOnes false when setRoles(false) is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        component.tournament = tournament;

        component.setRoles(false);

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith({
            tournament: tournament,
            roles: [],
            newOnes: false
        });
    });
});

