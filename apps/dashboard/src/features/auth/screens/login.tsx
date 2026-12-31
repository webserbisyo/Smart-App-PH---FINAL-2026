import { words } from '@smartapp/core';
import type { LoginNextPath, LoginSide } from '@/app/guards';
import { usePageTitle } from '@/app/use-page-title';
import { AuthFrame } from '../auth-frame.js';
import { LoginForm } from '../login-form.js';

export function LoginScreen({
  next,
  side,
}: {
  next?: LoginNextPath | undefined;
  side?: LoginSide | undefined;
}) {
  usePageTitle(words.auth.loginTitle);
  return (
    <AuthFrame>
      <LoginForm next={next} side={side} />
    </AuthFrame>
  );
}
