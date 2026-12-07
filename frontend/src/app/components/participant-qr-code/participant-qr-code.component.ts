import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {QrCode} from "../../models/qr-code.model";
import {QrService} from "../../services/qr.service";
import {RbacService} from "../../services/rbac/rbac.service";
import {RbacActivity} from "../../services/rbac/rbac.activity";
import {UserSessionService} from "../../services/user-session.service";
import {Participant} from "../../models/participant";
import { MatSpinnerOverlayComponent } from '../mat-spinner-overlay/mat-spinner-overlay.component';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'participant-qr-code',
    templateUrl: './participant-qr-code.component.html',
    styleUrls: ['./participant-qr-code.component.scss'],
    imports: [MatSpinnerOverlayComponent, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class ParticipantQrCodeComponent implements OnInit {

  @Input()
  participant: Participant;
  @Input()
  port: number;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();

  protected qrCode: string | undefined;
  protected link: string | undefined;

  protected readonly RbacActivity = RbacActivity;

  constructor(private readonly qrService: QrService, private readonly userSessionService: UserSessionService, public readonly rbacService: RbacService) {

  }

  ngOnInit(): void {
    if (this.participant) {
      this.qrService.getParticipantQr(this.participant.id!, this.userSessionService.getNightMode(), this.port).subscribe((_qrCode: QrCode): void => {
        if (_qrCode) {
          this.qrCode = _qrCode.base64;
          this.link = _qrCode.content;
        } else {
          this.qrCode = undefined;
        }
      });
    }
  }

  close() {
    this.closed.emit();
  }
}
