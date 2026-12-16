import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const tenant = route.paramMap.get('tenant') ?? route.parent?.paramMap.get('tenant') ?? 'central';

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/', tenant, 'login']);
  }

  const required = route.data['permission'] as string | undefined;
  if (required && !auth.hasPermission(required)) {
    return router.createUrlTree(['/', tenant, 'overview']);
  }

  return true;
};
