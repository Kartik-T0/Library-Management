import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TenantShellComponent } from './layout/shell/tenant-shell.component';
import { OverviewComponent } from './features/overview/overview.component';
import { PlaceholderPageComponent } from './features/placeholder/placeholder-page.component';
import { AuthPageComponent } from './features/auth/auth-page.component';
import { MembersComponent } from './features/members/members.component';
import { CatalogComponent } from './features/catalog/catalog.component';
import { CirculationComponent } from './features/circulation/circulation.component';
import { SettingsComponent } from './features/settings/settings.component';
import { HoldsComponent } from './features/holds/holds.component';
import { permissionGuard } from './core/guards/permission.guard';

const routes: Routes = [
  { path: '', redirectTo: 'central/overview', pathMatch: 'full' },
  {
    path: ':tenant',
    component: TenantShellComponent,
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      { path: 'overview', component: OverviewComponent },
      { path: 'login', component: AuthPageComponent },
      { path: 'catalog', component: CatalogComponent, canActivate: [permissionGuard], data: { permission: 'books.view' } },
      { path: 'members', component: MembersComponent, canActivate: [permissionGuard], data: { permission: 'members.view' } },
      { path: 'circulation', component: CirculationComponent, canActivate: [permissionGuard], data: { permission: 'loans.issue' } },
      { path: 'holds', component: HoldsComponent, canActivate: [permissionGuard], data: { permission: 'holds.place' } },
      { path: 'settings', component: SettingsComponent, canActivate: [permissionGuard], data: { permission: 'tenant.manage' } },
      { path: 'help', component: PlaceholderPageComponent, data: { title: 'Help center' } }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule {}
