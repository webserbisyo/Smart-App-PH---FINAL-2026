import { Link } from '@tanstack/react-router';
import { LogOutIcon, StoreIcon } from 'lucide-react';
import { signupWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import { usePageTitle } from '@/app/use-page-title';
import { AuthFrame } from '../auth-frame.js';

const W = signupWords.demoMissing;

/**
 * A demo shop's login (app_metadata.demo_shop) whose shop is not loaded on this server: it is never sent to
 * the sign-up form, which would make a second "Kanto Smash" and trap the phone on step 2 (2026-11-30).
 */
export function DemoMissingScreen({ email }: { email: string }) {
  usePageTitle(W.pageTitle);
  return (
    <AuthFrame>
      <Card className="elevation-sm">
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <StoreIcon className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>
            <h1 className="text-xl font-bold">{W.title}</h1>
          </CardTitle>
          <CardDescription className="break-words">{W.line(email)}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="h-12 w-full text-base font-semibold"
            nativeButton={false}
            render={<Link to="/logout" />}
          >
            <LogOutIcon aria-hidden="true" />
            {signupWords.logOut}
          </Button>
        </CardContent>
      </Card>
    </AuthFrame>
  );
}
