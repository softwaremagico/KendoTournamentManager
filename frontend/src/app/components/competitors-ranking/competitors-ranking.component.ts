import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Tournament} from "../../models/tournament";
import {RankingService} from "../../services/ranking.service";
import {ScoreOfCompetitor} from "../../models/score-of-competitor";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {RbacBasedComponent} from "../RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import {Participant} from "../../models/participant";
import {Club} from "../../models/club";
import {ScoreType} from "../../models/score-type";
import { Type, BiitInputTextModule } from "@biit-solutions/wizardry-theme/inputs";
import {takeUntil} from "rxjs";
import { MatSpinnerOverlayComponent } from '../mat-spinner-overlay/mat-spinner-overlay.component';
import { FormsModule } from '@angular/forms';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { NgClass } from '@angular/common';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'competitors-ranking',
    templateUrl: './competitors-ranking.component.html',
    styleUrls: ['./competitors-ranking.component.scss'],
    imports: [MatSpinnerOverlayComponent, TranslocoDirective, BiitInputTextModule, FormsModule, BiitIconButtonModule, NgClass, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class CompetitorsRankingComponent extends RbacBasedComponent implements OnInit {

  competitorsScore: ScoreOfCompetitor[];
  @Input()
  tournament: Tournament | undefined;
  @Input()
  club: Club | undefined;
  @Input()
  competitor: Participant | undefined;
  @Input()
  showIndex: boolean | undefined;
  @Output()
  closed: EventEmitter<void> = new EventEmitter<void>();
  numberOfDays: number | undefined;

  protected readonly ScoreType = ScoreType;
  protected readonly Type = Type;

  constructor(private readonly rankingService: RankingService, public translateService: TranslocoService, rbacService: RbacService) {
    super(rbacService);
  }

  ngOnInit(): void {
    this.getRanking();
  }

  getRanking(): void {
    if (this.club?.id) {
      this.rankingService.getCompetitorsScoreRankingByClub(this.club.id).pipe(takeUntil(this.destroySubject)).subscribe((competitorsScore: ScoreOfCompetitor[]): void => {
        this.competitorsScore = competitorsScore;
      });
    } else if (this.tournament?.id) {
      this.rankingService.getCompetitorsScoreRankingByTournament(this.tournament.id).pipe(takeUntil(this.destroySubject)).subscribe((competitorsScore: ScoreOfCompetitor[]): void => {
        this.competitorsScore = competitorsScore;
      });
    } else {
      this.rankingService.getCompetitorsGlobalScoreRanking(undefined, this.numberOfDays).pipe(takeUntil(this.destroySubject)).subscribe((competitorsScore: ScoreOfCompetitor[]): void => {
        this.competitorsScore = competitorsScore;
        //Timeout to scroll after the component is drawn.
        setTimeout((): void => {
          this.scrollToScore(document.getElementById(this.competitor?.id + ""));
        }, 500);
      });
    }
  }

  closeDialog(): void {
    this.closed.emit();
  }

  downloadPDF(): void {
    if (this.club?.id) {
      this.rankingService.getCompetitorsScoreRankingByClubAsPdf(this.club.id).pipe(takeUntil(this.destroySubject)).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor: HTMLAnchorElement = document.createElement("a");
        anchor.download = "Competitors Ranking - " + this.club!.name + ".pdf";
        anchor.href = downloadURL;
        anchor.click();
      });
    } else if (this.tournament?.id) {
      this.rankingService.getCompetitorsScoreRankingByTournamentAsPdf(this.tournament.id).pipe(takeUntil(this.destroySubject)).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor: HTMLAnchorElement = document.createElement("a");
        anchor.download = "Competitors Ranking - " + this.tournament!.name + ".pdf";
        anchor.href = downloadURL;
        anchor.click();
      });
    } else {
      this.rankingService.getCompetitorsGlobalScoreRankingAsPdf(undefined, this.numberOfDays).pipe(takeUntil(this.destroySubject)).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor: HTMLAnchorElement = document.createElement("a");
        anchor.download = "Competitors Ranking.pdf";
        anchor.href = downloadURL;
        anchor.click();
      });
    }
  }

  scrollToScore(row: HTMLElement | null): void {
    if (row) {
      row.scrollIntoView({behavior: 'smooth'});
    }
  }

  daysChanged(): void {
    this.getRanking();
  }

}
