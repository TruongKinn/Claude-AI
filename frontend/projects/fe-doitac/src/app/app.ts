import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Gốc ứng dụng: khung cổng đối tác nằm trong PartnerLayoutComponent (xem app.routes.ts). */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
