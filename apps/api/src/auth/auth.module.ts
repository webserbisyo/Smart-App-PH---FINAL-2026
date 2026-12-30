import { Global, Module } from '@nestjs/common';
import { AUTH_PROVIDER } from './auth-provider.js';
import { AuthController } from './auth.controller.js';
import { MemberAuthController } from './member-auth.controller.js';
import { MemberSessions } from './member-sessions.js';
import { PinVault } from './pin-vault.js';
import { PasswordDates } from './password-dates.service.js';
import { SessionService } from './session.service.js';
import { StaffSessions } from './staff-sessions.js';
import { SupabaseAuthProvider } from './supabase-auth.provider.js';

@Global()
@Module({
  controllers: [AuthController, MemberAuthController],
  providers: [
    { provide: AUTH_PROVIDER, useClass: SupabaseAuthProvider },
    SessionService,
    MemberSessions,
    StaffSessions,
    PinVault,
    PasswordDates,
  ],
  exports: [AUTH_PROVIDER, SessionService, MemberSessions, StaffSessions, PinVault],
})
export class AuthModule {}
