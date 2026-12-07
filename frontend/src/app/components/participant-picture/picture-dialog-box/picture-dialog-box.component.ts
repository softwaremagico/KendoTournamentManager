import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {RbacBasedComponent} from "../../RbacBasedComponent";
import {RbacService} from "../../../services/rbac/rbac.service";
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'picture-dialog-box',
    templateUrl: './picture-dialog-box.component.html',
    styleUrls: ['./picture-dialog-box.component.scss'],
    imports: [BiitButtonModule, TranslocoPipe]
})
export class PictureDialogBoxComponent extends RbacBasedComponent {

  @Output()
  closed: EventEmitter<void> = new EventEmitter<void>();

  @Input()
  participantPicture: string;

  constructor(rbacService: RbacService) {
    super(rbacService);
  }

  closeDialog() {
    this.closed.emit();
  }

}
