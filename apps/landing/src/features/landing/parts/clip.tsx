'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@smartapp/ui/lib/utils';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cueAt, mediaUrl, type ClipFile } from '../media';
import { runVideo, usePlaying } from '../stage';
import { Picture } from './picture';
import { PlayButton } from './play-button';

export interface ClipProps {
  clip: ClipFile;
  label: string;
  /** One line per cue, shown under the frame as the clip plays. */
  lines?: readonly string[];
  words: { play: string; pause: string };
  /** The device frame's classes. */
  frame: string;
  className?: string;
  /** The corner of the pause button, when another device stands in front of the usual one. */
  corner?: 'left';
}

/**
 * A recorded screen in its device frame (T214): silent, looping, whole screen in view. It loads and plays only on
 * stage, starts from its picture, and always has a pause button. The picture stays under the video, so there is
 * never an empty frame.
 */
export function Clip({ clip, label, lines, words, frame, className, corner }: ClipProps) {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [cue, setCue] = useState(0);
  const [started, setStarted] = useState(false);
  const { playing, on, calm, toggle, stop } = usePlaying(root, { clip: true });

  useEffect(() => {
    if (video.current) runVideo(video.current, mediaUrl(`${clip.file}.mp4`), playing, stop);
  }, [clip.file, playing, stop]);

  const cues = clip.cues ?? [];
  const tap = cues[cue]?.tap;
  const button = <PlayButton on={on} {...words} onClick={toggle} />;
  return (
    <figure ref={root} className={cn('land-device', frame, className)}>
      <div data-frame>
        <div data-screen>
          <Picture file={clip.file} alt="" width={clip.width} height={clip.height} />
          <video
            ref={video}
            muted
            loop
            playsInline
            preload="none"
            width={clip.width}
            height={clip.height}
            aria-label={label}
            onPlaying={() => setStarted(true)}
            onTimeUpdate={
              cues.length > 1
                ? (event) => setCue(cueAt(cues, event.currentTarget.currentTime))
                : undefined
            }
            className={started ? undefined : 'opacity-0'}
          />
          {tap && started && !calm ? (
            <i
              key={cue}
              aria-hidden="true"
              style={cssVars({ '--tap-x': `${tap.x}%`, '--tap-y': `${tap.y}%` })}
              className="land-tap animate-land-ring"
            />
          ) : null}
        </div>
      </div>
      {lines ? (
        <figcaption
          data-caption
          className="mt-4 flex min-h-12 items-center justify-between gap-2.5 px-1 text-base/snug font-extrabold"
        >
          <span key={cue} className="motion-safe:animate-land-in">
            {lines[cue]}
          </span>
          {button}
        </figcaption>
      ) : (
        <div
          className={cn(
            'absolute -bottom-3 z-4 rounded-full bg-land-ink text-land-white',
            corner === 'left' ? '-left-1' : '-right-1',
          )}
        >
          {button}
        </div>
      )}
    </figure>
  );
}
