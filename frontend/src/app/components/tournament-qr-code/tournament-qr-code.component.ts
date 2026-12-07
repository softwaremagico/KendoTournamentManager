import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Optional, Output} from '@angular/core';
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {Tournament} from '../../models/tournament';
import {QrService} from '../../services/qr.service';
import {QrCode} from '../../models/qr-code.model';
import {RbacActivity} from '../../services/rbac/rbac.activity';
import {RbacService} from '../../services/rbac/rbac.service';
import {UserSessionService} from '../../services/user-session.service';
import { MatSpinnerOverlayComponent } from '../mat-spinner-overlay/mat-spinner-overlay.component';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';
import {TournamentExtendedPropertiesService} from '../../services/tournament-extended-properties.service';
import {TournamentExtendedProperty} from '../../models/tournament-extended-property.model';
import {TournamentExtraPropertyKey} from '../../models/tournament-extra-property-key';
import { BiitToggleModule } from '@biit-solutions/wizardry-theme/inputs';
import { FormsModule } from '@angular/forms';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-qr-code',
    templateUrl: './tournament-qr-code.component.html',
    styleUrls: ['./tournament-qr-code.component.scss'],
    imports: [TranslocoDirective, MatSpinnerOverlayComponent, MatIconButton, MatIcon, BiitButtonModule, BiitPopupModule, BiitToggleModule, FormsModule, TranslocoPipe, HasPermissionPipe]
})
export class TournamentQrCodeComponent implements OnInit {

  @Input()
  tournament: Tournament;
  @Input()
  port: number;
  @Input()
  mode: 'fights' | 'registration' = 'fights';
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();

  qrCode: string | undefined;
  link: string | undefined;
  copied: boolean = false;
  showRenewConfirmation: boolean = false;
  renewalWarning: string = '';
  allowTeamSelection: boolean = true;
  teamSelectionBusy: boolean = true;
  private teamSelectionProperty?: TournamentExtendedProperty;

  protected readonly RbacActivity = RbacActivity;

  constructor(private readonly qrService: QrService, private readonly userSessionService: UserSessionService, public rbacService: RbacService,
              private readonly tournamentExtendedPropertiesService: TournamentExtendedPropertiesService,
              @Optional() private readonly translocoService?: TranslocoService) {
  }

  ngOnInit(): void {
    if (this.tournament) {
      const nightMode: boolean = this.userSessionService.getNightMode();
      const source = this.mode === 'registration'
        ? this.qrService.getRegistrationQr(this.tournament, nightMode, this.port)
        : this.qrService.getGuestsQr(this.tournament, nightMode, this.port);
      source.subscribe((_qrCode: QrCode): void => this.applyQrCode(_qrCode));
      if (this.mode === 'registration') {
        this.loadTeamSelectionProperty();
      }
    }
  }

  private applyQrCode(_qrCode: QrCode | null | undefined): void {
    if (_qrCode) {
      this.qrCode = _qrCode.base64;
      this.link = _qrCode.content;
    } else {
      this.qrCode = undefined;
      this.link = undefined;
    }
    this.copied = false;
  }

  closeDialog(): void {
    this.closed.emit();
  }

  copyLink(): void {
    if (!this.link || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(this.link).then(
      () => this.copied = true,
      () => this.copied = false
    );
  }

  private download(blob: Blob, type: string, fileName: string): void {
    if (!blob) {
      return;
    }
    const downloadBlob: Blob = new Blob([blob], {type});
    const downloadURL: string = window.URL.createObjectURL(downloadBlob);
    const anchor: HTMLAnchorElement = document.createElement('a');
    anchor.download = fileName;
    anchor.href = downloadURL;
    anchor.click();
  }

  downloadQrAsPdf(): void {
    if (this.tournament) {
      if (this.mode === 'registration') {
        this.qrService.getRegistrationQrAsPdf(this.tournament, this.port).subscribe((pdf: Blob): void => {
          this.download(pdf, 'application/pdf', `Tournament - ${this.tournament.name} - registration QR .pdf`);
        });
      } else {
        this.qrService.getGuestsQrAsPdf(this.tournament).subscribe((html: Blob): void => {
          if (html !== null) {
            const blob: Blob = new Blob([html], {type: 'application/pdf'});
            const downloadURL: string = window.URL.createObjectURL(blob);

            const anchor: HTMLAnchorElement = document.createElement("a");
            anchor.download = "Tournament - " + this.tournament.name + " - QR .pdf";
            anchor.href = downloadURL;
            anchor.click();
          }
        });
      }
    }
  }

  downloadQrAsPng(): void {
    if (this.tournament && this.mode === 'registration') {
      this.qrService.getRegistrationQrAsPng(this.tournament, this.userSessionService.getNightMode(), this.port)
        .subscribe((png: Blob): void => {
          this.download(png, 'image/png', `Tournament - ${this.tournament.name} - registration QR.png`);
        });
    }
  }

  renewRegistrationQr(): void {
    if (!this.tournament || this.mode !== 'registration' || !this.rbacService.isAllowed(RbacActivity.EDIT_TOURNAMENT)) {
      return;
    }
    this.renewalWarning = this.translocoService
      ? String(this.translocoService.translate('registrationQrRenewWarning'))
      : 'Renewing invalidates the current registration link. Continue?';
    this.showRenewConfirmation = true;
  }

  cancelRenewRegistration(): void {
    this.showRenewConfirmation = false;
  }

  confirmRenewRegistration(): void {
    this.showRenewConfirmation = false;
    if (!this.tournament || this.mode !== 'registration') {
      return;
    }
    this.qrService.renewRegistrationQr(this.tournament, this.userSessionService.getNightMode(), this.port)
      .subscribe((_qrCode: QrCode): void => this.applyQrCode(_qrCode));
  }

  private loadTeamSelectionProperty(): void {
    if (!this.tournament?.id) {
      return;
    }
    this.tournamentExtendedPropertiesService.getByTournament(this.tournament)
      .subscribe((properties: TournamentExtendedProperty[]): void => {
        this.teamSelectionProperty = properties?.find(property =>
          property.propertyKey === TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION);
        this.allowTeamSelection = this.teamSelectionProperty?.propertyValue?.toLowerCase() !== 'false';
        this.teamSelectionBusy = !properties;
      });
  }

  onTeamSelectionChange(value: boolean): void {
    if (!this.tournament || this.mode !== 'registration' || this.teamSelectionBusy
      || !this.rbacService.isAllowed(RbacActivity.EDIT_TOURNAMENT)) {
      return;
    }
    const previousValue = this.allowTeamSelection;
    this.teamSelectionBusy = true;
    this.allowTeamSelection = value;
    const property = this.teamSelectionProperty ? TournamentExtendedProperty.clone(this.teamSelectionProperty)
      : new TournamentExtendedProperty(this.tournament, TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION, String(value));
    property.propertyValue = String(value);
    const request = this.teamSelectionProperty
      ? this.tournamentExtendedPropertiesService.update(property)
      : this.tournamentExtendedPropertiesService.add(property);
    request.subscribe((saved: TournamentExtendedProperty): void => {
      if (saved) {
        this.teamSelectionProperty = saved;
      } else {
        this.allowTeamSelection = previousValue;
      }
      this.teamSelectionBusy = false;
    });
  }
}
