'use client';

import { useEffect, useRef, useState } from 'react';
import { CLIPS, mediaUrl } from '../media';
import { runVideo, usePlaying } from '../stage';
import { Picture } from './picture';
import { PlayButton } from './play-button';

// Seconds in the phone clip: the tap on Add, the ticket flying off, and the order showing on the laptop.
const TAP = { from: 0.4, to: 3.3 };
const TICKET = { from: 2.75, to: 3.7 };
const LANDED = { from: 3.7, to: 7.4 };
const APART = 0.18;

type Beat = 'start' | 'tap' | 'ticket' | 'landed';

export function beatAt(seconds: number): Beat {
  if (seconds >= LANDED.from && seconds < LANDED.to) return 'landed';
  if (seconds >= TICKET.from && seconds < TICKET.to) return 'ticket';
  if (seconds >= TAP.from && seconds < TAP.to) return 'tap';
  return 'start';
}

export interface HeroStageProps {
  words: {
    board: string;
    phone: string;
    tapsAdd: string;
    lands: string;
    play: string;
    pause: string;
  };
  ticket: string;
  price: string;
}

/** The first screen's two clips, played as one: the phone leads and the laptop follows it. */
export function HeroStage({ words, ticket, price }: HeroStageProps) {
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLVideoElement>(null);
  const phone = useRef<HTMLVideoElement>(null);
  const [beat, setBeat] = useState<Beat>('start');
  const [started, setStarted] = useState({ board: false, phone: false });
  const { playing, on, calm, toggle, stop } = usePlaying(root, { clip: true });

  useEffect(() => {
    const lead = phone.current;
    const follow = board.current;
    if (!lead || !follow) return undefined;
    runVideo(lead, mediaUrl(`${CLIPS.heroPhone.file}.mp4`), playing, stop);
    runVideo(follow, mediaUrl(`${CLIPS.heroBoard.file}.mp4`), playing, stop);
    if (!playing) return undefined;
    let frame = 0;
    const tick = () => {
      const now = lead.currentTime;
      setBeat(beatAt(now));
      const ready = !lead.paused && !follow.paused && !follow.seeking && follow.readyState > 2;
      if (ready && now < follow.duration - 0.4 && Math.abs(follow.currentTime - now) > APART) {
        follow.currentTime = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, stop]);

  return (
    <div ref={root} data-landed={beat === 'landed' || undefined} className="land-stage">
      <figure data-part="phone" className="land-device land-phone">
        <div data-frame>
          <div data-screen>
            <Picture file={CLIPS.heroPhone.file} alt="" width={540} height={1174} load="first" />
            <video
              ref={phone}
              muted
              loop
              playsInline
              preload="none"
              width={540}
              height={1174}
              aria-label={words.phone}
              onPlaying={() => setStarted((s) => ({ ...s, phone: true }))}
              className={started.phone ? undefined : 'opacity-0'}
            />
          </div>
        </div>
      </figure>
      <figure data-part="laptop" className="land-device land-laptop">
        <div data-frame>
          <div data-screen>
            <Picture file={CLIPS.heroBoard.file} alt="" width={1280} height={800} load="early" />
            <video
              ref={board}
              muted
              loop
              playsInline
              preload="none"
              width={1280}
              height={800}
              aria-label={words.board}
              onPlaying={() => setStarted((s) => ({ ...s, board: true }))}
              className={started.board ? undefined : 'opacity-0'}
            />
          </div>
        </div>
      </figure>
      <span
        data-part="add"
        data-on={calm || beat === 'tap' || beat === 'ticket'}
        className="land-label"
      >
        {words.tapsAdd}
      </span>
      <span data-part="lands" data-on={calm || beat === 'landed'} className="land-label">
        {words.lands}
      </span>
      {beat === 'ticket' && !calm ? (
        <span data-part="ticket" aria-hidden="true" className="land-ticket animate-land-ticket">
          {ticket}
          <br />
          {price}
        </span>
      ) : null}
      <PlayButton
        on={on}
        play={words.play}
        pause={words.pause}
        onClick={toggle}
        data-part="pause"
        className="border-land-white bg-land-ink text-land-white"
      />
    </div>
  );
}
