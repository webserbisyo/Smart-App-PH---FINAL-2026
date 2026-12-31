import { handOverWords, teamCodeText } from '@smartapp/core';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { cn } from 'cn';
import { HandOverSteps } from '@/app/hand-over';

/**
 * The short team code beside a link (T255), read out or typed in the app. It opens the same device as the link, so
 * it lives as long as the link does.
 */
export function TeamCode({
  code,
  name,
  steps = null,
  className,
}: {
  code: string;
  name: string;
  steps?: readonly string[] | null;
  className?: string | undefined;
}) {
  const text = teamCodeText(code);
  return (
    <div className={cn('flex flex-col items-center gap-4', className)}>
      <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-muted p-4">
        <span className="text-sm font-semibold text-muted-foreground">{handOverWords.code}</span>
        <p
          aria-label={handOverWords.codeAria(name)}
          className="font-mono text-3xl font-extrabold tracking-widest text-foreground"
        >
          {text}
        </p>
        <CopyButton value={text} label={handOverWords.codeCopy} className="h-11 font-semibold" />
      </div>
      {steps ? <HandOverSteps steps={steps} /> : null}
    </div>
  );
}
