import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TenantShellComponent } from './layout/shell/tenant-shell.component';
import { OverviewComponent } from './features/overview/overview.component';
import { PlaceholderPageComponent } from './features/placeholder/placeholder-page.component';
import { AuthPageComponent } from './features/auth/auth-page.component';

const routes: Routes = [
  { path: '', redirectTo: 'central/overview', pathMatch: 'full' },
  {
    path: ':tenant',
    component: TenantShellComponent,
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      { path: 'overview', component: OverviewComponent },
      { path: 'login', component: AuthPageComponent },
      { path: 'catalog', component: PlaceholderPageComponent, data: { title: 'Book catalog' } },
      { path: 'members', component: PlaceholderPageComponent, data: { title: 'Members' } },
      { path: 'circulation', component: PlaceholderPageComponent, data: { title: 'Circulation' } },
      { path: 'settings', component: PlaceholderPageComponent, data: { title: 'Settings' } },
      { path: 'help', component: PlaceholderPageComponent, data: { title: 'Help center' } }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule {}
