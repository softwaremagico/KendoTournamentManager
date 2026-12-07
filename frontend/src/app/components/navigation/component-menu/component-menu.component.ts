import {ChangeDetectionStrategy, Component, OnInit, TemplateRef} from '@angular/core';
import {TemplateService} from "../../../services/template.service";
import { NgTemplateOutlet } from '@angular/common';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'component-menu',
    templateUrl: './component-menu.component.html',
    styleUrls: ['./component-menu.component.scss'],
    imports: [NgTemplateOutlet]
})
export class ComponentMenuComponent implements OnInit{
  template: TemplateRef<any> | null = null;

  constructor(private readonly templateService: TemplateService) { }

  ngOnInit() {
    this.templateService.currentTemplate.subscribe(template => this.template = template);
  }
}
