import * as React from 'react';
import { KeyRoundIcon, TabletIcon } from 'lucide-react';
import {
  callName,
  errorWords,
  handOverWords,
  teamCodeText,
  teamWords,
  type DeviceLink,
  type TeamPerson,
} from '@smartapp/core';
import { errorCodeOf, useLinkDevice } from '@smartapp/data';
import { HandOver, HandOverSteps } from '@/app/hand-over';
import { useShop } from '@/app/shop';
import { EmailLink } from './email-link.js';
import { joinLink } from './join-link.js';
import { TeamCode } from './team-code.js';

const W = teamWords.firstPin;

/**
 * The link to someone's own phone, made as this opens: read the message and send it, or let them scan. Their PIN is
 * never in it. `tablet` adds the way in on the shop's tablet: first when the shop has one.
 */
export function PersonLink({
  person,
  tablet = null,
}: {
  person: TeamPerson;
  tablet?: { ready: boolean } | null;
}) {
  const shop = useShop();
  const { mutate, isError, error } = useLinkDevice();
  const [made, setMade] = React.useState<DeviceLink | null>(null);
  const first = tablet?.ready ? 'tablet' : 'send';
  // The link is made when a way that needs it opens, so a shop that uses only its tablet lists no waiting phone.
  const asked = React.useRef(false);
  const ask = React.useCallback(
    (way: string) => {
      if (way === 'tablet' || asked.current) return;
      asked.current = true;
      mutate({ kind: 'own', staffId: person.id }, { onSuccess: setMade });
    },
    [mutate, person.id],
  );
  React.useEffect(() => ask(first), [ask, first]);
  const name = callName(person.name, []);
  const link = made ? joinLink(made.teamCode) : null;
  return (
    <HandOver
      message={
        link &&
        made &&
        handOverWords.teamMessage({
          name,
          shop: shop.name,
          link,
          code: teamCodeText(made.teamCode),
        })
      }
      problem={isError ? errorWords(errorCodeOf(error)) : null}
      onWay={ask}
      to={name}
      link={link}
      name={name}
      note={handOverWords.pinApart}
      first={first}
      more={made ? <EmailLink deviceId={made.device.id} code={made.code} /> : null}
      others={[
        {
          id: 'code',
          label: handOverWords.codeTab,
          icon: KeyRoundIcon,
          content: made ? (
            <TeamCode code={made.teamCode} name={name} steps={handOverWords.codeSteps(name)} />
          ) : (
            <p className="py-6 text-center text-base text-muted-foreground">
              {isError ? errorWords(errorCodeOf(error)) : handOverWords.making}
            </p>
          ),
        },
        ...(tablet
          ? [
              {
                id: 'tablet',
                label: handOverWords.tablet,
                icon: TabletIcon,
                content: tablet.ready ? (
                  <HandOverSteps steps={[W.tapFace(name), handOverWords.thenPin]} />
                ) : (
                  <p className="py-6 text-center text-base text-balance text-muted-foreground">
                    {W.noTablet}
                  </p>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}
