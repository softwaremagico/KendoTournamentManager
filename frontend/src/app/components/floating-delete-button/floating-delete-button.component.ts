import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {biitIcon} from "@biit-solutions/biit-icons-collection";
import { BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'floating-delete-button',
    templateUrl: './floating-delete-button.component.html',
    styleUrls: ['./floating-delete-button.component.scss'],
    imports: [BiitIconButtonModule]
})
export class FloatingDeleteButtonComponent {
  @Input() icon: biitIcon;
  @Input() checked: boolean = false;
}
