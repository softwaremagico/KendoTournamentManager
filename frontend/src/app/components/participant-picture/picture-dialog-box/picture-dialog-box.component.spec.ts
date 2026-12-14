import type { MockedObject } from "vitest";
import { RbacService } from '../../../services/rbac/rbac.service';
import { PictureDialogBoxComponent } from './picture-dialog-box.component';

describe('PictureDialogBoxComponent', () => {
    let component: PictureDialogBoxComponent;
    let rbacServiceSpy: MockedObject<RbacService>;

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        component = new PictureDialogBoxComponent(rbacServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should set participantPicture input', () => {
        component.participantPicture = 'data:image/png;base64,abc';

        expect(component.participantPicture).toBe('data:image/png;base64,abc');
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });
});
