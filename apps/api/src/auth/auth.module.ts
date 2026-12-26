import { Global, Module } from '@nestjs/common';
import { AUTH_PROVIDER } from './auth-provider.js';
import { AuthController } from './auth.controller.js';
import { MemberAuthController } from './member-auth.controller.js';
import { MemberSessions } from './member-sessions.js';
import { SessionService } from './session.service.js';
import { SupabaseAuthProvider } from './supabase-auth.provider.js';

@Global()
@Module({
  controllers: [AuthController, MemberAuthController],
  providers: [
    { provide: AUTH_PROVIDER, useClass: SupabaseAuthProvider },
    SessionService,
    MemberSessions,
  ],
  exports: [AUTH_PROVIDER, SessionService, MemberSessions],
})
export class AuthModule {}
