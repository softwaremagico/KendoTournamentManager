import {ChangeDetectionStrategy, Component, EventEmitter, Output} from '@angular/core';
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {UserSessionService} from "../../services/user-session.service";
import { BiitRadioButtonModule } from '@biit-solutions/wizardry-theme/inputs';
import { FormsModule } from '@angular/forms';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'language-selector',
    templateUrl: './language-selector.component.html',
    styleUrls: ['./language-selector.component.scss'],
    imports: [TranslocoDirective, BiitRadioButtonModule, FormsModule, BiitButtonModule, TranslocoPipe]
})
export class LanguageSelectorComponent {

  protected languages: string[];
  protected selectedLanguage: string;

  @Output() closed: EventEmitter<void> = new EventEmitter<void>();

  constructor(private readonly translocoService: TranslocoService, private readonly userSessionService: UserSessionService) {
    this.languages = this.translocoService.getAvailableLangs() as string[];
    this.selectedLanguage = this.userSessionService.getLanguage();
  }

  close() {
    this.closed.emit();
  }

  switchLanguage(): void {
    this.translocoService.setActiveLang(this.selectedLanguage);
    this.userSessionService.setLanguage(this.selectedLanguage);
  }
}
