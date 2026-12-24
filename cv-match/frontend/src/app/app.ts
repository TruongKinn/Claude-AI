import { Component } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { AnalyzeComponent } from './analyze';
import { AskComponent } from './ask';
import { JobsComponent } from './jobs';

@Component({
  selector: 'app-root',
  imports: [AnalyzeComponent, AskComponent, JobsComponent, NzTabsModule],
  templateUrl: './app.html',
})
export class App {}
