import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {Duel} from "../../../../models/duel";
import { DrawPipe } from '../../../../pipes/draw-pipe/draw.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'draw',
    templateUrl: './draw.component.html',
    styleUrls: ['./draw.component.scss'],
    imports: [DrawPipe]
})
export class DrawComponent {

  @Input()
  duel: Duel;

}
