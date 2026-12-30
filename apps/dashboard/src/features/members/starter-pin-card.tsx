import {
  addMemberWords,
  formatManila,
  formatPhPhone,
  handOverWords,
  type StarterPin,
} from '@smartapp/core';
import { MemberAvatar } from '@/app/members/member-avatar';
import { HandOver, PinToGive } from '@/app/hand-over';
import { useCardMessage } from './card-message.js';

const W = addMemberWords;

/**
 * A starter PIN to hand over (T216, T243): it shows only here, once. The owner reads the message before it goes,
 * or lets the customer scan. The QR and the link fill in the member code; the PIN is never in them, so a forwarded
 * link alone opens nothing.
 */
export function StarterPinCard({ made }: { made: StarterPin }) {
  const { member, pin, until } = made;
  const code = member.memberCode ?? '';
  const card = useCardMessage();
  const { link, message } = card({ name: member.name, memberCode: code, pin });
  return (
    <div className="flex flex-col gap-4">
      <PinToGive
        face={
          <MemberAvatar name={member.name} avatar={member.avatar} className="size-16 text-xl" />
        }
        title={W.pinTitle}
        pin={pin}
        line={handOverWords.pinLine(formatManila(until, 'date'))}
      />
      <HandOver
        message={message}
        strong={[pin, code]}
        to={member.phone ? formatPhPhone(member.phone) : member.name}
        phone={member.phone || null}
        link={link}
        name={member.name}
      />
    </div>
  );
}
